import { and, asc, count, eq, isNull } from "drizzle-orm";
import type { DbOrTx } from "@/db";
import { accessRequests, listings, session, user } from "@/db/schema";
import type { AccessRequestInput } from "@/lib/access-request";
import { normalizeEmail } from "@/lib/auth-allow";
import { getSetting, setSetting } from "./settings";

/** Store one request from the front page; returns its id for the log and the admin mail. */
export async function createAccessRequest(db: DbOrTx, input: AccessRequestInput): Promise<number> {
  const [row] = await db
    .insert(accessRequests)
    .values({
      kind: input.kind,
      name: input.name,
      email: input.email,
      school: input.kind === "school" ? input.school : input.school || null,
      message: input.message,
    })
    .returning({ id: accessRequests.id });
  return row.id;
}

export interface PendingAccessRequest {
  id: number;
  kind: string;
  name: string;
  email: string;
  school: string | null;
  message: string;
  createdAt: Date;
}

/** Requests nobody has approved or dismissed yet, oldest first. Admin only. */
export async function listPendingAccessRequests(db: DbOrTx): Promise<PendingAccessRequest[]> {
  return db
    .select({
      id: accessRequests.id,
      kind: accessRequests.kind,
      name: accessRequests.name,
      email: accessRequests.email,
      school: accessRequests.school,
      message: accessRequests.message,
      createdAt: accessRequests.createdAt,
    })
    .from(accessRequests)
    .where(isNull(accessRequests.handledAt))
    .orderBy(asc(accessRequests.id));
}

/** Addresses outside the allowed domains that may sign in because the admin approved them. */
/** How many requests are waiting: the admin frame's badge, on every admin page, so a count and not the rows. */
export async function countPendingAccessRequests(db: DbOrTx): Promise<number> {
  const [row] = await db.select({ n: count() }).from(accessRequests).where(isNull(accessRequests.handledAt));
  return row?.n ?? 0;
}

export async function approvedEmails(db: DbOrTx): Promise<string[]> {
  return (await getSetting(db, "approved_emails")).emails;
}

export async function isEmailApproved(db: DbOrTx, email: string): Promise<boolean> {
  return (await approvedEmails(db)).includes(normalizeEmail(email));
}

/** Marks a pending request handled; returns its address, or null when there is no such pending request. */
async function closeRequest(db: DbOrTx, id: number): Promise<string | null> {
  const [row] = await db
    .update(accessRequests)
    .set({ handledAt: new Date() })
    .where(and(eq(accessRequests.id, id), isNull(accessRequests.handledAt)))
    .returning({ email: accessRequests.email });
  return row ? normalizeEmail(row.email) : null;
}

/**
 * Approve: the request is closed and its address is a student from now on
 * (assertEmailAllowed gives an approved address the student tier). An
 * account that already exists with that address as a community account is
 * made a student now, and signed out so no cached session keeps the old
 * tier. Null when it was already handled or is gone.
 */
export async function approveAccessRequest(db: DbOrTx, id: number, adminId: string): Promise<string | null> {
  return db.transaction(async (tx) => {
    const email = await closeRequest(tx, id);
    if (!email) return null;
    const list = await approvedEmails(tx);
    if (!list.includes(email)) await setSetting(tx, "approved_emails", { emails: [...list, email] }, adminId);
    const promoted = await tx
      .update(user)
      .set({ tier: "student" })
      .where(and(eq(user.email, email), eq(user.tier, "community")))
      .returning({ id: user.id });
    for (const p of promoted) await tx.delete(session).where(eq(session.userId, p.id));
    return email;
  });
}

/** Dismiss: closed without approving. False when it was already handled or is gone. */
export async function dismissAccessRequest(db: DbOrTx, id: number): Promise<boolean> {
  return (await closeRequest(db, id)) !== null;
}

/**
 * Takes an approval back. Since phase 31 anyone can sign in, so revoking
 * means the address is a community account again: an existing account
 * without a listing is made community and signed out (its next request sees
 * the public board). One with a listing stays a student until the listing is
 * gone ("kept_student"), since a community account can't own one; ban it in
 * People to cut it off. False when the address was not approved.
 */
export async function revokeApprovedEmail(db: DbOrTx, email: string, adminId: string): Promise<false | "revoked" | "kept_student"> {
  const target = normalizeEmail(email);
  const list = await approvedEmails(db);
  if (!list.includes(target)) return false;
  await setSetting(db, "approved_emails", { emails: list.filter((e) => e !== target) }, adminId);
  const [account] = await db.select({ id: user.id, role: user.role }).from(user).where(eq(user.email, target));
  if (!account || account.role === "admin") return "revoked";
  const [listing] = await db.select({ id: listings.id }).from(listings).where(eq(listings.userId, account.id)).limit(1);
  if (listing) return "kept_student";
  await db.update(user).set({ tier: "community" }).where(eq(user.id, account.id));
  await db.delete(session).where(eq(session.userId, account.id));
  return "revoked";
}
