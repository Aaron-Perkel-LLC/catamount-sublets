import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { DbOrTx } from "@/db";
import { listings, undeliverableAddresses, user } from "@/db/schema";
import { UNDELIVERABLE_DETAIL_MAX, type UndeliverableReason } from "@/lib/undeliverable";
import { publicListingWhere, reachAddressSql } from "./visibility";

/**
 * undeliverable_addresses: what the mail provider's webhook says can't be
 * reached, and the ways a row goes again. Admin pages and the webhook only;
 * rows carry addresses.
 */

export interface Undeliverable {
  address: string;
  reason: UndeliverableReason;
  detail: string | null;
  firstAt: Date;
  lastAt: Date;
  events: number;
}

/** The provider's explanation as one line, short enough to show. */
export function oneLine(detail: string | null | undefined): string | null {
  const s = (detail ?? "").replace(/\s+/g, " ").trim();
  return s ? s.slice(0, UNDELIVERABLE_DETAIL_MAX) : null;
}

/** Records (or re-records) an address as unreachable; `first` when it wasn't already. */
export async function recordUndeliverable(
  db: DbOrTx,
  v: { address: string; reason: UndeliverableReason; detail?: string | null; providerEmailId?: string | null; at: Date },
): Promise<{ first: boolean }> {
  const address = v.address.trim().toLowerCase();
  const detail = oneLine(v.detail);
  const [before] = await db.select({ address: undeliverableAddresses.address }).from(undeliverableAddresses).where(eq(undeliverableAddresses.address, address));
  await db
    .insert(undeliverableAddresses)
    .values({ address, reason: v.reason, detail, providerEmailId: v.providerEmailId ?? null, firstAt: v.at, lastAt: v.at })
    .onConflictDoUpdate({
      target: undeliverableAddresses.address,
      set: {
        reason: v.reason,
        detail: sql`coalesce(${detail}, ${undeliverableAddresses.detail})`,
        providerEmailId: sql`coalesce(${v.providerEmailId ?? null}, ${undeliverableAddresses.providerEmailId})`,
        lastAt: sql`greatest(${undeliverableAddresses.lastAt}, ${v.at})`,
        events: sql`${undeliverableAddresses.events} + 1`,
      },
    });
  return { first: !before };
}

/** Forgets an address (it works again); true when there was a row. */
export async function clearUndeliverable(db: DbOrTx, address: string): Promise<boolean> {
  const rows = await db.delete(undeliverableAddresses).where(eq(undeliverableAddresses.address, address.trim().toLowerCase())).returning({ address: undeliverableAddresses.address });
  return rows.length > 0;
}

/**
 * On sign-in: a code reached the account's address and they typed it, so the
 * mailbox works. Not for a session the admin opened as them (impersonation).
 */
export async function clearUndeliverableForUser(db: DbOrTx, userId: string): Promise<boolean> {
  const rows = await db
    .delete(undeliverableAddresses)
    .where(sql`${undeliverableAddresses.address} = (select ${user.email} from ${user} where ${user.id} = ${userId})`)
    .returning({ address: undeliverableAddresses.address });
  return rows.length > 0;
}

export async function undeliverableByAddress(db: DbOrTx, addresses: string[]): Promise<Map<string, Undeliverable>> {
  const list = [...new Set(addresses.map((a) => a.trim().toLowerCase()).filter(Boolean))];
  if (list.length === 0) return new Map();
  const rows = await db.select().from(undeliverableAddresses).where(inArray(undeliverableAddresses.address, list));
  return new Map(rows.map((r) => [r.address, { address: r.address, reason: r.reason as UndeliverableReason, detail: r.detail, firstAt: r.firstAt, lastAt: r.lastAt, events: r.events }]));
}

/** Listings on the board right now whose poster is reached at this address (their contact email, or the account's when they gave none). */
export async function boardListingsReachedAt(db: DbOrTx, address: string): Promise<number[]> {
  const rows = await db
    .select({ id: listings.id })
    .from(listings)
    .where(and(publicListingWhere(), sql`${reachAddressSql()} = ${address.trim().toLowerCase()}`));
  return rows.map((r) => r.id);
}

/**
 * A spam report: the account at this address gets Stop email (no more group
 * email or announcements), marked as from a complaint. Nothing else changes:
 * someone who reported one message as spam still gets their sign-in codes
 * and the messages seekers send about their listing. Returns the accounts
 * newly marked.
 */
export async function markComplaint(db: DbOrTx, address: string, at: Date): Promise<string[]> {
  const rows = await db
    .update(user)
    .set({ noEmail: true, noEmailAt: at, noEmailSource: "complaint" })
    .where(and(eq(user.email, address.trim().toLowerCase()), eq(user.noEmail, false)))
    .returning({ id: user.id });
  return rows.map((r) => r.id);
}
