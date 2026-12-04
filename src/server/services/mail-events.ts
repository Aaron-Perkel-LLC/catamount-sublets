import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { inArray } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import { listings } from "@/db/schema";
import { appUrl } from "@/env";
import { boardListingsReachedAt, markComplaint, oneLine, recordUndeliverable } from "@/server/data/undeliverable";
import { listingSnapshot, noticeUnreachable } from "@/server/email/notices";
import { log } from "@/server/log";

/**
 * What the mail provider tells us after a send (its webhook,
 * src/app/api/email/webhook/route.ts), for every kind of mail and every
 * sending subdomain: one webhook on the account covers them all.
 *
 * - A hard bounce (`email.bounced` with type Permanent) or a suppressed send
 *   (`email.suppressed`: the provider wouldn't try an address on its
 *   suppression list) records the address as undeliverable. A listing whose
 *   poster is reached there (its contact email, or the account's) is then
 *   off the board (posterReachableWhere), and the admin gets a notice for
 *   each listing that just came off.
 * - A spam report (`email.complained`) marks the account at that address
 *   Stop email. It doesn't hide anything.
 * - A soft bounce, an auto-reply ("no longer at this school"), and every
 *   other event change nothing. An auto-reply never reaches the webhook at
 *   all: it is ordinary mail to the sender's inbox.
 *
 * Every handler is idempotent: the provider delivers at least once.
 */

/* ------------------------------------------------------------ signature */

/** How far a signed timestamp may be from now, either way (the Standard Webhooks default). */
const TOLERANCE_SECONDS = 5 * 60;

/**
 * The provider signs with Standard Webhooks (svix): an HMAC-SHA256 of
 * `${id}.${timestamp}.${raw body}` keyed with the base64 part of the
 * `whsec_…` secret, sent as space-separated `v1,<base64>` signatures. Checked
 * against the raw body, before anything is parsed.
 */
export function verifyWebhookSignature(
  v: { body: string; id: string | null; timestamp: string | null; signature: string | null },
  secret: string,
  now: Date = new Date(),
): boolean {
  if (!v.id || !v.timestamp || !v.signature) return false;
  const ts = Number(v.timestamp);
  if (!Number.isInteger(ts) || Math.abs(now.getTime() / 1000 - ts) > TOLERANCE_SECONDS) return false;
  let key: Buffer;
  try {
    key = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  } catch {
    return false;
  }
  if (key.length === 0) return false;
  const expected = createHmac("sha256", key).update(`${v.id}.${v.timestamp}.${v.body}`).digest();
  for (const part of v.signature.split(" ")) {
    const [version, sig] = part.split(",", 2);
    if (version !== "v1" || !sig) continue;
    const given = Buffer.from(sig, "base64");
    if (given.length === expected.length && timingSafeEqual(given, expected)) return true;
  }
  return false;
}

/* --------------------------------------------------------------- events */

const address = z.string().trim().toLowerCase().max(320);
const mailEvent = z.object({
  type: z.string(),
  created_at: z.string().optional(),
  data: z
    .object({
      email_id: z.string().optional(),
      to: z.union([z.array(address), address]).optional(),
      bounce: z.object({ type: z.string().optional(), subType: z.string().optional(), message: z.string().optional() }).partial().optional(),
      suppressed: z.object({ type: z.string().optional(), message: z.string().optional() }).partial().optional(),
    })
    .passthrough(),
});
export type MailEvent = z.infer<typeof mailEvent>;

export function parseMailEvent(raw: unknown): MailEvent | null {
  const r = mailEvent.safeParse(raw);
  return r.success ? r.data : null;
}

export interface MailEventResult {
  /** What it did: `undeliverable`, `complaint`, or `ignored`. */
  action: "undeliverable" | "complaint" | "ignored";
  addresses: number;
  /** Listings that came off the board because of it. */
  hidden: number[];
}

/** A hard bounce: permanent, by the provider's own word. A soft one (a full mailbox, a server down) is left alone. */
export function isHardBounce(e: MailEvent): boolean {
  return e.type === "email.bounced" && (e.data.bounce?.type ?? "").toLowerCase() === "permanent";
}

export async function handleMailEvent(db: Db, e: MailEvent, now: Date = new Date()): Promise<MailEventResult> {
  const to = [...new Set(Array.isArray(e.data.to) ? e.data.to : e.data.to ? [e.data.to] : [])].filter((a) => a.includes("@"));
  const at = parseDate(e.created_at) ?? now;
  const ref = e.data.email_id ?? null;

  if (e.type === "email.complained") {
    let marked = 0;
    for (const a of to) marked += (await markComplaint(db, a, at)).length;
    log.info("mail_event.complaint", { ref, accounts: marked });
    return { action: "complaint", addresses: to.length, hidden: [] };
  }

  const bounced = isHardBounce(e);
  const suppressed = e.type === "email.suppressed";
  if (!bounced && !suppressed) {
    log.info("mail_event.ignored", { type: e.type.slice(0, 40), ref, soft: e.type === "email.bounced" });
    return { action: "ignored", addresses: to.length, hidden: [] };
  }

  const detail = oneLine(bounced ? (e.data.bounce?.message ?? e.data.bounce?.subType) : (e.data.suppressed?.message ?? e.data.suppressed?.type));
  const hidden: number[] = [];
  for (const a of to) {
    // The listings on the board before, so a notice goes only for those this takes off.
    const before = await boardListingsReachedAt(db, a);
    await recordUndeliverable(db, { address: a, reason: bounced ? "bounce" : "suppressed", detail, providerEmailId: ref, at });
    const still = new Set(await boardListingsReachedAt(db, a));
    const off = before.filter((id) => !still.has(id));
    hidden.push(...off);
    if (off.length) await tellAdmin(db, off, { address: a, how: bounced ? "bounced" : "was suppressed", detail });
  }
  log.info("mail_event.undeliverable", { ref, reason: bounced ? "bounce" : "suppressed", addresses: to.length, hidden: hidden.length });
  return { action: "undeliverable", addresses: to.length, hidden };
}

async function tellAdmin(db: Db, ids: number[], v: { address: string; how: "bounced" | "was suppressed"; detail: string | null }) {
  const owners = new Map((await db.select({ id: listings.id, userId: listings.userId }).from(listings).where(inArray(listings.id, ids))).map((r) => [r.id, r.userId]));
  for (const id of ids) {
    try {
      const snap = await listingSnapshot(db, id);
      if (snap) await noticeUnreachable(snap, { ...v, personUrl: `${appUrl()}/admin/people/${owners.get(id) ?? ""}` });
    } catch (error) {
      // The listing is already off the board; a notice that fails must not make the provider retry the event.
      log.error("mail_event.notice_failed", error, { listingId: id });
    }
  }
}

function parseDate(s: string | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
