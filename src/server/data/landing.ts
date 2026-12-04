import { asc, count, desc, inArray, sql } from "drizzle-orm";
import type { DbOrTx } from "@/db";
import { listingPhotos, listings } from "@/db/schema";
import { landingCountKey, landingSearchQuery, MAX_RENT_CHOICES } from "@/lib/landing-search";
import { semesterLabel } from "@/lib/semesters";
import { listingFilterWhere } from "./listings";
import { boardSemesters } from "./semesters";
import { type Audience, audienceWhere, publicListingWhere } from "./visibility";

export interface LandingBoard {
  /** Cover thumbnails of the newest listings on the signed-out board (a listing kept to signed-in students never shows here). */
  thumbs: string[];
  count: number;
  /** "Spring 2027" / "Spring & Summer 2027" / "" */
  semesters: string;
  /** The same semesters as codes and names, for the front page's semester picker. */
  semesterChoices: { code: string; name: string }[];
}

/**
 * The front page's facts: what is on the board right now. Public, and read
 * without a session, so it carries thumbnails and counts only. The count is
 * the whole board; the covers come only from listings shown to signed-out
 * visitors.
 */
export async function landingBoard(db: DbOrTx): Promise<LandingBoard> {
  // Three questions at once, then the covers in one query (it was one query per listing, one after another).
  const [[{ n }], open, sems] = await Promise.all([
    db.select({ n: count() }).from(listings).where(publicListingWhere()),
    db
      .select({ id: listings.id })
      .from(listings)
      .where(audienceWhere("public"))
      .orderBy(desc(listings.id))
      // More than the front page's twelve tiles, because a listing with no photo has no cover.
      .limit(16),
    // The semesters of the signed-out board: everyone sees this page, and a semester only signed-in-only listings run for stays unnamed.
    boardSemesters(db, "public"),
  ]);
  const ids = open.map((l) => l.id);
  // Each listing's first photo (DISTINCT ON keeps the first row per listing in this order); a listing with no photo has none.
  const covers = ids.length
    ? await db
        .selectDistinctOn([listingPhotos.listingId], { listingId: listingPhotos.listingId, thumb: listingPhotos.thumbUrl })
        .from(listingPhotos)
        .where(inArray(listingPhotos.listingId, ids))
        .orderBy(listingPhotos.listingId, asc(listingPhotos.sortOrder), asc(listingPhotos.id))
    : [];
  const thumbOf = new Map(covers.map((c) => [c.listingId, c.thumb]));
  const thumbs = ids.map((id) => thumbOf.get(id)).filter((t): t is string => Boolean(t));
  return { thumbs, count: n, semesters: semesterLabel(sems.map((s) => s.name)), semesterChoices: sems };
}

/**
 * How many listings each choice in the front page's search would open on
 * Browse, keyed by landingCountKey(semester, cap) with "" for "any", so the
 * form can show the number and switch itself off at zero. Each count is
 * Browse's own filter (listingFilterWhere) for the viewer's audience, all in
 * one query. Counts only, so it is safe for any viewer.
 */
export async function landingSearchCounts(db: DbOrTx, audience: Audience, semesterCodes: string[]): Promise<Record<string, number>> {
  const choices = ["", ...semesterCodes].flatMap((semester) => ["", ...MAX_RENT_CHOICES.map(String)].map((cap) => ({ semester, cap })));
  const columns = Object.fromEntries(
    choices.map(({ semester, cap }, i) => [`c${i}`, sql<number>`(count(*) filter (where ${listingFilterWhere(landingSearchQuery(semester, cap), audience)}))::int`]),
  );
  const [row] = await db.select(columns).from(listings);
  return Object.fromEntries(choices.map(({ semester, cap }, i) => [landingCountKey(semester, cap), row?.[`c${i}`] ?? 0]));
}
