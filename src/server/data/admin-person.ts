import "server-only";
import { and, count, desc, eq, max, sql } from "drizzle-orm";
import type { DbOrTx } from "@/db";
import { accessRequests, digestSends, digestSubscriptions, emailDeliveries, emails, listings, savedSearches, session, user } from "@/db/schema";
import type { ResolvedRange } from "@/lib/admin-range";
import { type DeliveryStatus, type EmailAudience, isGroup } from "@/lib/email";
import { type AdminPost, adminPosts } from "./admin-listings";
import { type ListingNumbers, listingNumbers } from "./admin-metrics";
import { shownName } from "./names";
import { type Undeliverable, undeliverableByAddress } from "./undeliverable";

/**
 * One person as the admin sees them: the account, their listing and its
 * numbers, their alerts, the email the admin sent them and any access
 * request from their address. Admin pages only (the caller has checked the
 * admin); it carries their email and saved searches.
 *
 * Never what they looked at or who they got in touch with: the activity log
 * keeps only a one-way code for the person (src/db/schema/events.ts), and
 * this page doesn't work it back out.
 */
export interface PersonProfile {
  id: string;
  email: string;
  /** Their shown name (shownName); null when there is none. */
  name: string | null;
  /** First and last as they typed them at /welcome; null until asked. */
  firstName: string | null;
  lastName: string | null;
  role: "admin" | "user";
  /** Student (a school address, or approved) or community (any other address). */
  tier: "student" | "community";
  banned: boolean;
  banReason: string | null;
  noEmail: boolean;
  noEmailAt: Date | null;
  /** `admin`, `unsubscribe` (the one-click link in a group email), or `complaint` (they reported one of ours as spam). */
  noEmailSource: string | null;
  /** Mail to their account's address bounces (undeliverable_addresses); null when it doesn't. */
  bounce: Undeliverable | null;
  /** Their listing's own contact email, when it is set and differs from the account's, and whether mail to it bounces. */
  contactEmail: { address: string; bounce: Undeliverable | null } | null;
  createdAt: Date;
  lastLoginAt: Date | null;
  /** The later of the last sign-in and the last use of a session (sessions refresh at most daily). */
  lastSeenAt: Date | null;
  /** Signed in on this many devices right now (unexpired sessions). */
  sessions: number;
  /** Their login on the old site, for a migrated account. */
  legacyNetid: string | null;
  listing: (AdminPost & { numbers: ListingNumbers }) | null;
  alerts: { on: boolean; onSince: Date | null; searches: { name: string; query: string }[]; digestsSent: number; lastDigestAt: Date | null };
  emails: { id: number; subject: string; to: string; group: boolean; status: DeliveryStatus; reason: string | null; at: Date | null }[];
  requests: { id: number; kind: string; createdAt: Date; handledAt: Date | null }[];
}

const ZERO: ListingNumbers = { views: 0, contacts: 0, converted: 0, shares: 0, arrivals: 0, views14: 0 };

/** The person's profile, with their listing's numbers over `r`; null for no such account. */
export async function personProfile(db: DbOrTx, userId: string, r: ResolvedRange): Promise<PersonProfile | null> {
  const [u] = await db
    .select({ u: user, displayName: listings.displayName, contactEmail: listings.contactEmail })
    .from(user)
    .leftJoin(listings, eq(listings.userId, user.id))
    .where(eq(user.id, userId));
  if (!u) return null;
  const p = u.u;

  const [[sess], posts, [sub], searches, [digests], sent, requests] = await Promise.all([
    db
      .select({ live: sql<number>`count(*) filter (where ${session.expiresAt} > now())::int`, lastUsed: max(session.updatedAt) })
      .from(session)
      .where(eq(session.userId, userId)),
    adminPosts(db, { ownerId: userId }),
    db.select({ enabled: digestSubscriptions.enabled, enabledAt: digestSubscriptions.enabledAt }).from(digestSubscriptions).where(eq(digestSubscriptions.userId, userId)),
    db.select({ name: savedSearches.name, query: savedSearches.query }).from(savedSearches).where(eq(savedSearches.userId, userId)).orderBy(savedSearches.createdAt, savedSearches.id),
    db
      .select({ n: count(), last: max(digestSends.createdAt) })
      .from(digestSends)
      .where(and(eq(digestSends.userId, userId), eq(digestSends.status, "sent"))),
    db
      .select({
        id: emails.id,
        subject: emails.subject,
        toLabel: emails.toLabel,
        audience: emails.audience,
        status: emailDeliveries.status,
        reason: emailDeliveries.reason,
        sentAt: emailDeliveries.sentAt,
        lastAttemptAt: emailDeliveries.lastAttemptAt,
        createdAt: emailDeliveries.createdAt,
      })
      .from(emailDeliveries)
      .innerJoin(emails, eq(emails.id, emailDeliveries.emailId))
      .where(and(eq(emailDeliveries.userId, userId), eq(emailDeliveries.test, false)))
      .orderBy(desc(emailDeliveries.createdAt), desc(emails.id))
      .limit(50),
    db
      .select({ id: accessRequests.id, kind: accessRequests.kind, createdAt: accessRequests.createdAt, handledAt: accessRequests.handledAt })
      .from(accessRequests)
      .where(eq(accessRequests.email, p.email))
      .orderBy(desc(accessRequests.createdAt)),
  ]);

  const contact = u.contactEmail?.trim().toLowerCase() || null;
  const otherContact = contact && contact !== p.email ? contact : null;
  const bounces = await undeliverableByAddress(db, [p.email, ...(otherContact ? [otherContact] : [])]);
  const post = posts[0] ?? null;
  const numbers = post ? ((await listingNumbers(db, r, post.id)).get(post.id) ?? ZERO) : ZERO;
  const lastUsed = sess?.lastUsed ?? null;
  const lastSeenAt = [p.lastLoginAt, lastUsed].filter((d): d is Date => d instanceof Date).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;

  return {
    id: p.id,
    email: p.email,
    name: shownName({ displayName: u.displayName }, p, p.email),
    firstName: p.firstName,
    lastName: p.lastName,
    role: p.role === "admin" ? "admin" : "user",
    tier: p.tier === "student" ? "student" : "community",
    banned: Boolean(p.banned),
    banReason: p.banReason ?? null,
    noEmail: p.noEmail,
    noEmailAt: p.noEmailAt,
    noEmailSource: p.noEmailSource,
    bounce: bounces.get(p.email) ?? null,
    contactEmail: otherContact ? { address: otherContact, bounce: bounces.get(otherContact) ?? null } : null,
    createdAt: p.createdAt,
    lastLoginAt: p.lastLoginAt,
    lastSeenAt,
    sessions: Number(sess?.live ?? 0),
    legacyNetid: p.legacyNetid,
    listing: post ? { ...post, numbers } : null,
    alerts: {
      on: Boolean(sub?.enabled),
      onSince: sub?.enabled ? (sub.enabledAt ?? null) : null,
      searches,
      digestsSent: Number(digests?.n ?? 0),
      lastDigestAt: digests?.last ?? null,
    },
    emails: sent.map((e) => ({
      id: e.id,
      subject: e.subject,
      to: e.toLabel ?? "",
      group: isGroup(e.audience as EmailAudience),
      status: e.status as DeliveryStatus,
      reason: e.reason,
      at: e.sentAt ?? e.lastAttemptAt ?? e.createdAt,
    })),
    requests,
  };
}
