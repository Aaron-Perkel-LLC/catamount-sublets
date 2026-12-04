import { and, count, desc, eq, inArray, notExists, sql } from "drizzle-orm";
import type { Db, DbOrTx } from "@/db";
import { listings, savedListings, user } from "@/db/schema";
import { LIMITS } from "@/config/site";
import type { CampusKey } from "@/lib/campus";
import { parseListingQuery } from "@/lib/listing-filters";
import { audienceFor, type ViewerRef } from "@/lib/viewer";
import { boardListings, type ListingDto } from "./listings";
import { type PublicListing, publicListingsByIds } from "./public-listings";
import { audienceWhere } from "./visibility";

/**
 * Saved listings (the heart). Every function takes the person's id and
 * touches only their rows (hard rule 6). What a person may save, and what
 * their Saved page shows, is their own board: audienceWhere() for their
 * level, so a community account can neither save nor be shown a listing kept
 * to students, and gets PublicListing only (rule 9).
 */

type SignedIn = Extract<ViewerRef, { userId: string }>;

/** The ids the person has saved, newest save first. Not filtered by the board: the heart only shows on listings they can see. */
export async function savedListingIds(db: DbOrTx, userId: string): Promise<number[]> {
  const rows = await db
    .select({ id: savedListings.listingId })
    .from(savedListings)
    .where(eq(savedListings.userId, userId))
    .orderBy(desc(savedListings.createdAt), desc(savedListings.listingId));
  return rows.map((r) => r.id);
}

export type SaveResult = "saved" | "not_found" | "limit";

/**
 * Save a listing that is on the person's board. Anything else (no such
 * listing, off the board, kept to students for a community account) is the
 * same "not_found", so saving is not a way to ask whether a listing exists.
 * Saving twice is fine. The person's row is locked, so two saves at once
 * cannot both slip under the cap.
 */
export async function saveListing(db: Db, viewer: SignedIn, listingId: number): Promise<SaveResult> {
  return db.transaction(async (tx) => {
    const [me] = await tx.select({ id: user.id }).from(user).where(eq(user.id, viewer.userId)).for("update");
    if (!me) return "not_found";
    const [onBoard] = await tx
      .select({ id: listings.id })
      .from(listings)
      .where(and(eq(listings.id, listingId), audienceWhere(audienceFor(viewer.level))))
      .limit(1);
    if (!onBoard) return "not_found";
    const [already] = await tx
      .select({ id: savedListings.listingId })
      .from(savedListings)
      .where(and(eq(savedListings.userId, viewer.userId), eq(savedListings.listingId, listingId)));
    if (already) return "saved";
    const [{ n }] = await tx.select({ n: count() }).from(savedListings).where(eq(savedListings.userId, viewer.userId));
    if (Number(n) >= LIMITS.savedListingsMax) return "limit";
    await tx.insert(savedListings).values({ userId: viewer.userId, listingId }).onConflictDoNothing();
    return "saved";
  });
}

/** Take a listing off the person's Saved page. Nothing to remove is not an error: the heart ends up empty either way. */
export async function unsaveListing(db: DbOrTx, userId: string, listingId: number): Promise<void> {
  await db.delete(savedListings).where(and(eq(savedListings.userId, userId), eq(savedListings.listingId, listingId)));
}

export interface SavedBoard {
  /** The saved listings on the person's board, newest save first: ListingDto for students and the admin, PublicListing for a community account. */
  listings: (ListingDto | PublicListing)[];
  /** Saved, but not on their board now (paused, taken, its semester over, or kept to students). A count only: which ones is not said. */
  unavailable: number;
}

/** The Saved page: Browse's own query for the person's audience, narrowed to what they saved. */
export async function savedBoard(db: DbOrTx, viewer: SignedIn, campus: CampusKey): Promise<SavedBoard> {
  const ids = await savedListingIds(db, viewer.userId);
  if (ids.length === 0) return { listings: [], unavailable: 0 };
  const found: (ListingDto | PublicListing)[] =
    audienceFor(viewer.level) === "full"
      ? await boardListings(db, { ...parseListingQuery({}), campus }, { viewerId: viewer.userId, narrow: inArray(listings.id, ids) })
      : await publicListingsByIds(db, ids, campus);
  const order = new Map(ids.map((id, i) => [id, i]));
  found.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  return { listings: found, unavailable: ids.length - found.length };
}

/** Drop the person's saves that are not on their board now; returns how many went. */
export async function removeUnavailableSaved(db: DbOrTx, viewer: SignedIn): Promise<number> {
  const rows = await db
    .delete(savedListings)
    .where(
      and(
        eq(savedListings.userId, viewer.userId),
        notExists(
          db
            .select({ one: sql`1` })
            .from(listings)
            .where(and(eq(listings.id, savedListings.listingId), audienceWhere(audienceFor(viewer.level)))),
        ),
      ),
    )
    .returning({ id: savedListings.listingId });
  return rows.length;
}
