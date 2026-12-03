import { createHmac } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { relayTarget } from "@/server/data/poster-messages";
import { setListingSemesters } from "@/server/data/semesters";
import { clearUndeliverableForUser, undeliverableByAddress } from "@/server/data/undeliverable";
import { audienceWhere } from "@/server/data/visibility";
import { changeEmail, clearBounce } from "./admin";
import { handleMailEvent, type MailEvent, parseMailEvent, verifyWebhookSignature } from "./mail-events";

/**
 * Posters whose mail stops arriving (3 Dec 2026): the provider's webhook
 * records hard bounces and suppressed sends, which take a listing off the
 * board when its poster is reached at that address; spam reports mark Stop
 * email; signing in, the admin's Clear and Change email bring it back.
 */
let db: Db;
let close: () => Promise<void>;
let seq = 0;

async function mkUser(email: string, tier: "student" | "community" = "student") {
  const [u] = await db.insert(s.user).values({ email, name: email.split("@")[0], tier }).returning({ id: s.user.id });
  return u.id;
}

async function mkListing(userId: string, contactEmail: string | null = null) {
  const n = ++seq;
  const [l] = await db.insert(s.listings).values({ userId, price: 700 + n, address: `${n} Bounce St, Burlington`, lat: 44.4778, lon: -73.1965, areaLat: 44.478, areaLon: -73.196, contactEmail }).returning({ id: s.listings.id });
  await setListingSemesters(db, l.id, [{ code: "spring27", position: 0 }]);
  await db.insert(s.listingPhotos).values({ listingId: l.id, sortOrder: 0, stem: `b${n}`.padEnd(32, "x"), displayUrl: "d", thumbUrl: "t", cardUrl: "c", sha256: "0".repeat(64) });
  return l.id;
}

async function onBoard(id: number, audience: "full" | "public" = "full") {
  const rows = await db.select({ id: s.listings.id }).from(s.listings).where(and(eq(s.listings.id, id), audienceWhere(audience)));
  return rows.length === 1;
}

const bounce = (to: string, type = "Permanent"): MailEvent => parseMailEvent({ type: "email.bounced", created_at: "2026-12-03T15:00:00.000Z", data: { email_id: "em_1", to: [to], bounce: { type, subType: "General", message: "550 5.1.1 mailbox unavailable" } } })!;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await db.insert(s.semesters).values({ code: "spring27", name: "Spring 2027", active: true });
});
afterAll(() => close());

describe("the webhook signature", () => {
  const secret = `whsec_${Buffer.from("a test signing key").toString("base64")}`;
  const sign = (id: string, ts: string, body: string) => `v1,${createHmac("sha256", Buffer.from("a test signing key")).update(`${id}.${ts}.${body}`).digest("base64")}`;
  const now = new Date("2026-12-03T15:00:00Z");
  const ts = String(Math.floor(now.getTime() / 1000));
  const body = JSON.stringify({ type: "email.bounced", data: {} });

  it("accepts a good signature, among others", () => {
    expect(verifyWebhookSignature({ body, id: "msg_1", timestamp: ts, signature: sign("msg_1", ts, body) }, secret, now)).toBe(true);
    expect(verifyWebhookSignature({ body, id: "msg_1", timestamp: ts, signature: `v1,AAAA ${sign("msg_1", ts, body)}` }, secret, now)).toBe(true);
  });

  it("refuses a changed body, another id, a stale timestamp, a missing header or another secret", () => {
    const sig = sign("msg_1", ts, body);
    expect(verifyWebhookSignature({ body: body + " ", id: "msg_1", timestamp: ts, signature: sig }, secret, now)).toBe(false);
    expect(verifyWebhookSignature({ body, id: "msg_2", timestamp: ts, signature: sig }, secret, now)).toBe(false);
    expect(verifyWebhookSignature({ body, id: "msg_1", timestamp: ts, signature: sig }, secret, new Date(now.getTime() + 6 * 60_000))).toBe(false);
    expect(verifyWebhookSignature({ body, id: "msg_1", timestamp: ts, signature: null }, secret, now)).toBe(false);
    expect(verifyWebhookSignature({ body, id: "msg_1", timestamp: ts, signature: sig }, `whsec_${Buffer.from("another key").toString("base64")}`, now)).toBe(false);
  });
});

describe("a hard bounce", () => {
  it("takes the poster's listing off the board for everyone, and the relay with it", async () => {
    const grad = await mkUser("grad1@uvm.edu");
    const id = await mkListing(grad);
    expect(await onBoard(id)).toBe(true);
    const r = await handleMailEvent(db, bounce("Grad1@UVM.edu"));
    expect(r).toMatchObject({ action: "undeliverable", hidden: [id] });
    expect(await onBoard(id)).toBe(false);
    expect(await onBoard(id, "public")).toBe(false);
    expect(await relayTarget(db, id, "public")).toBeNull();
    const row = (await undeliverableByAddress(db, ["grad1@uvm.edu"])).get("grad1@uvm.edu");
    expect(row).toMatchObject({ reason: "bounce", detail: "550 5.1.1 mailbox unavailable", events: 1 });
  });

  it("is idempotent: a repeat counts, hides nothing new", async () => {
    const r = await handleMailEvent(db, bounce("grad1@uvm.edu"));
    expect(r.hidden).toEqual([]);
    expect((await undeliverableByAddress(db, ["grad1@uvm.edu"])).get("grad1@uvm.edu")?.events).toBe(2);
  });

  it("follows the address seekers reach: the contact email when there is one", async () => {
    const a = await mkUser("poster2@uvm.edu");
    const withContact = await mkListing(a, "Personal2@Gmail.com");
    await handleMailEvent(db, bounce("poster2@uvm.edu"));
    expect(await onBoard(withContact)).toBe(true); // seekers still reach them at the personal address
    await handleMailEvent(db, bounce("personal2@gmail.com"));
    expect(await onBoard(withContact)).toBe(false);
  });

  it("a soft bounce and other events change nothing", async () => {
    const u = await mkUser("full3@uvm.edu");
    const id = await mkListing(u);
    expect((await handleMailEvent(db, bounce("full3@uvm.edu", "Transient"))).action).toBe("ignored");
    expect((await handleMailEvent(db, parseMailEvent({ type: "email.delivered", data: { to: ["full3@uvm.edu"] } })!)).action).toBe("ignored");
    expect(await onBoard(id)).toBe(true);
  });

  it("a suppressed send counts as unreachable too", async () => {
    const u = await mkUser("supp4@uvm.edu");
    const id = await mkListing(u);
    await handleMailEvent(db, parseMailEvent({ type: "email.suppressed", data: { to: ["supp4@uvm.edu"], suppressed: { type: "OnAccountSuppressionList", message: "On the suppression list." } } })!);
    expect(await onBoard(id)).toBe(false);
    expect((await undeliverableByAddress(db, ["supp4@uvm.edu"])).get("supp4@uvm.edu")?.reason).toBe("suppressed");
  });
});

describe("coming back", () => {
  it("signing in clears the account's address (a code arrived)", async () => {
    const u = await mkUser("back5@uvm.edu");
    const id = await mkListing(u);
    await handleMailEvent(db, bounce("back5@uvm.edu"));
    expect(await onBoard(id)).toBe(false);
    expect(await clearUndeliverableForUser(db, u)).toBe(true);
    expect(await onBoard(id)).toBe(true);
  });

  it("the admin's Clear", async () => {
    const u = await mkUser("clear6@uvm.edu");
    const id = await mkListing(u);
    await handleMailEvent(db, bounce("clear6@uvm.edu"));
    expect(await clearBounce(db, " Clear6@uvm.edu ")).toEqual({ ok: true, data: { cleared: true } });
    expect(await onBoard(id)).toBe(true);
    expect(await clearBounce(db, "clear6@uvm.edu")).toEqual({ ok: true, data: { cleared: false } });
  });
});

describe("a spam report", () => {
  it("marks the account Stop email, from a complaint, and hides nothing", async () => {
    const u = await mkUser("spam7@uvm.edu");
    const id = await mkListing(u);
    const r = await handleMailEvent(db, parseMailEvent({ type: "email.complained", data: { to: ["spam7@uvm.edu"] } })!);
    expect(r.action).toBe("complaint");
    const [row] = await db.select({ noEmail: s.user.noEmail, source: s.user.noEmailSource }).from(s.user).where(eq(s.user.id, u));
    expect(row).toEqual({ noEmail: true, source: "complaint" });
    expect(await onBoard(id)).toBe(true);
  });
});

describe("Change email", () => {
  it("moves a graduate with a listing to a personal address: still a student, contact cleared, signed out, listing back", async () => {
    const u = await mkUser("grad8@uvm.edu");
    const id = await mkListing(u, "grad8@uvm.edu");
    await db.insert(s.session).values({ userId: u, token: "t8", expiresAt: new Date(Date.now() + 86_400_000), updatedAt: new Date() });
    await handleMailEvent(db, bounce("grad8@uvm.edu"));
    expect(await onBoard(id)).toBe(false);

    const dry = await changeEmail(db, u, "Grad8@Gmail.com", true);
    expect(dry).toEqual({
      ok: true,
      data: { from: "grad8@uvm.edu", to: "grad8@gmail.com", tierBefore: "student", tierAfter: "student", keptStudentForListing: true, listingId: id, contactEmailCleared: true, oldBouncing: true, newBouncing: false },
    });
    const [still] = await db.select({ email: s.user.email }).from(s.user).where(eq(s.user.id, u));
    expect(still.email).toBe("grad8@uvm.edu");

    expect((await changeEmail(db, u, "grad8@gmail.com", false)).ok).toBe(true);
    const [after] = await db.select({ email: s.user.email, tier: s.user.tier }).from(s.user).where(eq(s.user.id, u));
    expect(after).toEqual({ email: "grad8@gmail.com", tier: "student" });
    const [l] = await db.select({ contactEmail: s.listings.contactEmail }).from(s.listings).where(eq(s.listings.id, id));
    expect(l.contactEmail).toBeNull();
    expect(await db.select().from(s.session).where(eq(s.session.userId, u))).toHaveLength(0);
    expect(await onBoard(id)).toBe(true);
    // The old address is still dead, and stays recorded.
    expect((await undeliverableByAddress(db, ["grad8@uvm.edu"])).has("grad8@uvm.edu")).toBe(true);
  });

  it("without a listing, the new address decides the tier", async () => {
    const u = await mkUser("seeker9@uvm.edu");
    const r = await changeEmail(db, u, "seeker9@gmail.com", false);
    expect(r.ok && r.data.tierAfter).toBe("community");
    const [after] = await db.select({ tier: s.user.tier }).from(s.user).where(eq(s.user.id, u));
    expect(after.tier).toBe("community");
  });

  it("refuses an address in use, a throwaway one, the same one, an admin, and nonsense", async () => {
    const u = await mkUser("ten10@uvm.edu");
    await mkUser("taken10@gmail.com", "community");
    const [adm] = await db.insert(s.user).values({ email: "boss10@uvm.edu", name: "boss", role: "admin", tier: "student" }).returning({ id: s.user.id });
    expect(await changeEmail(db, u, "taken10@gmail.com", true)).toMatchObject({ ok: false });
    expect(await changeEmail(db, u, "x10@mailinator.com", true)).toMatchObject({ ok: false });
    expect(await changeEmail(db, u, "TEN10@uvm.edu", true)).toEqual({ ok: false, error: "That's already their address." });
    expect(await changeEmail(db, adm.id, "boss10@gmail.com", true)).toMatchObject({ ok: false });
    expect(await changeEmail(db, u, "not an address", true)).toMatchObject({ ok: false });
  });
});
