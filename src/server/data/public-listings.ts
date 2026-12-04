import { and, count, eq, gt, inArray, lte, ne, not, type SQL, sql } from "drizzle-orm";
import { PUBLIC_AREA } from "@/config/site";
import type { DbOrTx } from "@/db";
import { listings } from "@/db/schema";
import { amenityCounts, listingCardTags, type AmenityFlags, type CardTag } from "@/lib/card-tags";
import { easternDate, postedAgo } from "@/lib/dates";
import { type CampusKey, DEFAULT_CAMPUS } from "@/lib/campus";
import { milesFrom } from "@/lib/distance";
import type { Area } from "@/lib/geo-fuzz";
import { campusOf, filterCount, type ListingQuery, parseListingQuery } from "@/lib/listing-filters";
import { neighborhoodAt } from "@/lib/neighborhood";
import { type PriceBasis, sizeSummary, UTILITY_KINDS, type UtilityKind, type UtilityPayer } from "@/lib/options";
import { publicTitle } from "@/lib/public-title";
import { shareUrl } from "@/lib/share";
import { fuzzedArea } from "@/server/geo-fuzz";
import { boardListings, BROWSE_LIMIT, listingFilterWhere, orderFor, photosByListing } from "./listings";
import { labelFor, listingSemestersByListing } from "./semesters";
import { type Audience, audienceWhere, campusDistanceMiles, publicAudienceWhere, publicListingWhere } from "./visibility";

/**
 * The public surface (CLAUDE.md rule 9): everything a signed-out visitor
 * may learn about a listing, and the only listing shape any signed-out page,
 * prop, route handler, sitemap or metadata may take. There is no address,
 * no true coordinate, no real title (the address), no poster, no contact
 * no roommate gender or preference and no description (free text can hold
 * any of those, so it is signed-in only, and nothing derived from it is here
 * either), and toPublicListing() never reads them. Adding a field publishes it.
 */
export interface PublicListing {
  audience: "public";
  id: number;
  /** "2BR · Old North End": size and neighborhood, never the address. */
  title: string;
  /** What the poster typed: per room, or for the whole place (priceBasis). */
  price: number;
  /** The per-room price every filter and sort compares. */
  pricePerRoom: number;
  priceBasis: PriceBasis;
  /** How many rooms the listing sublets (1 for a room). */
  roomsAvailable: number;
  priceNegotiable: boolean;
  semesterLabel: string;
  semesterCodes: string[];
  bedrooms: number | null;
  bathrooms: number | null;
  roommates: number | null;
  sizeSummary: string;
  /** From the approximate area's center, to 0.1 mi. */
  distanceMi: number;
  /** The named area the approximate center falls in, or "Burlington area". */
  neighborhood: string;
  /** A circle that contains the place, never centered on it (src/server/geo-fuzz.ts). */
  area: Area;
  amenities: AmenityFlags;
  utilities: Record<UtilityKind, UtilityPayer>;
  utilityCost: number | null;
  postedAgo: string;
  photos: { display: string; thumb: string | null }[];
  /** The multi-room size chip and amenity tags (no roommate preference). */
  tags: CardTag[];
  moreTags: number;
}

/** The only columns a public listing is read from: no address, true point, description, poster or contact is selected at all. */
const PUBLIC_COLUMNS = {
  id: listings.id,
  price: listings.price,
  pricePerRoom: listings.pricePerRoom,
  priceBasis: listings.priceBasis,
  roomsAvailable: listings.roomsAvailable,
  priceNegotiable: listings.priceNegotiable,
  bedrooms: listings.bedrooms,
  bathrooms: listings.bathrooms,
  roommates: listings.roommates,
  areaLat: listings.areaLat,
  areaLon: listings.areaLon,
  utilityElectric: listings.utilityElectric,
  utilityGas: listings.utilityGas,
  utilityWater: listings.utilityWater,
  utilityInternet: listings.utilityInternet,
  utilityCost: listings.utilityCost,
  amenityFreeParking: listings.amenityFreeParking,
  amenityPaidParking: listings.amenityPaidParking,
  amenityLaundryFree: listings.amenityLaundryFree,
  amenityLaundryPaid: listings.amenityLaundryPaid,
  amenityDishwasher: listings.amenityDishwasher,
  amenityAirConditioning: listings.amenityAirConditioning,
  amenityPetsAllowed: listings.amenityPetsAllowed,
  amenityFurnished: listings.amenityFurnished,
  postedAt: listings.postedAt,
};

type PublicRow = {
  [K in keyof typeof PUBLIC_COLUMNS]: (typeof PUBLIC_COLUMNS)[K]["_"]["notNull"] extends true
    ? (typeof PUBLIC_COLUMNS)[K]["_"]["data"]
    : (typeof PUBLIC_COLUMNS)[K]["_"]["data"] | null;
};

/** One listing, projected. The caller has already checked it is on the signed-out board. */
export function toPublicListing(
  r: PublicRow,
  extra: { semesterLabel: string; semesterCodes: string[]; photos: { display: string; thumb: string | null }[]; campus?: CampusKey },
): PublicListing {
  if (r.areaLat === null || r.areaLon === null) throw new Error(`listing ${r.id} has no area`);
  const area: Area = { lat: r.areaLat, lon: r.areaLon, radiusM: PUBLIC_AREA.radiusM };
  const neighborhood = neighborhoodAt(area.lat, area.lon);
  const amenities: AmenityFlags = {
    freeParking: r.amenityFreeParking,
    paidParking: r.amenityPaidParking,
    laundryFree: r.amenityLaundryFree,
    laundryPaid: r.amenityLaundryPaid,
    dishwasher: r.amenityDishwasher,
    airConditioning: r.amenityAirConditioning,
    petsAllowed: r.amenityPetsAllowed,
    furnished: r.amenityFurnished,
  };
  const utilities = {
    electric: r.utilityElectric,
    gas: r.utilityGas,
    water: r.utilityWater,
    internet: r.utilityInternet,
  } as Record<UtilityKind, UtilityPayer>;
  return {
    audience: "public",
    id: r.id,
    title: publicTitle(r.bedrooms, neighborhood),
    price: r.price,
    pricePerRoom: r.pricePerRoom,
    priceBasis: r.priceBasis as PriceBasis,
    roomsAvailable: r.roomsAvailable,
    priceNegotiable: r.priceNegotiable,
    semesterLabel: extra.semesterLabel,
    semesterCodes: extra.semesterCodes,
    bedrooms: r.bedrooms,
    bathrooms: r.bathrooms,
    roommates: r.roommates,
    sizeSummary: sizeSummary(r),
    distanceMi: Math.round(milesFrom(extra.campus ?? DEFAULT_CAMPUS, area.lat, area.lon) * 10) / 10,
    neighborhood,
    area,
    amenities,
    utilities: Object.fromEntries(UTILITY_KINDS.map((k) => [k, utilities[k]])) as Record<UtilityKind, UtilityPayer>,
    utilityCost: r.utilityCost,
    postedAgo: postedAgo(r.postedAt),
    photos: extra.photos,
    tags: [],
    moreTags: 0,
  };
}

async function project(db: DbOrTx, rows: PublicRow[], campus: CampusKey = DEFAULT_CAMPUS): Promise<PublicListing[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [photos, semesters] = await Promise.all([photosByListing(db, ids), listingSemestersByListing(db, ids)]);
  const out = rows.map((r) => {
    const { label, codes } = labelFor(semesters.get(r.id) ?? [], true);
    return toPublicListing(r, { semesterLabel: label, semesterCodes: codes, photos: photos.get(r.id) ?? [], campus });
  });
  const counts = amenityCounts(out);
  return out.map((l) => {
    const { tags, more } = listingCardTags({ amenities: l.amenities, roommatePreference: "", roomsAvailable: l.roomsAvailable, bedrooms: l.bedrooms, roommates: l.roommates }, counts);
    return { ...l, tags, moreTags: more };
  });
}

export interface PublicBrowseResult {
  listings: PublicListing[];
  filterCount: number;
}

/**
 * The public board (signed-out visitors and community accounts): Browse's own
 * filter path (listingFilterWhere) with the "public" audience, so the
 * distance filter and "Closest" sort run on the approximate area, never the
 * true point. `narrow` only takes rows away (the digest's window).
 */
async function publicBoardRows(db: DbOrTx, q: ListingQuery, narrow?: SQL): Promise<PublicRow[]> {
  const query = { ...q, openTo: undefined };
  const distance = campusDistanceMiles("public", campusOf(query));
  const where = narrow ? and(listingFilterWhere(query, "public"), narrow)! : listingFilterWhere(query, "public");
  return db.select(PUBLIC_COLUMNS).from(listings).where(where).orderBy(...orderFor(query.sort, distance)).limit(BROWSE_LIMIT);
}

export async function publicBoardListings(db: DbOrTx, q: ListingQuery): Promise<PublicBrowseResult> {
  return { listings: await project(db, await publicBoardRows(db, q), campusOf(q)), filterCount: filterCount({ ...q, openTo: undefined }) };
}

/**
 * The public listings among these ids (a community account's Saved page): the
 * board's own query narrowed, so an id that is not on the public board is
 * simply not there.
 */
export async function publicListingsByIds(db: DbOrTx, ids: number[], campus: CampusKey = DEFAULT_CAMPUS): Promise<PublicListing[]> {
  if (ids.length === 0) return [];
  const q = { ...parseListingQuery({}), campus };
  return project(db, await publicBoardRows(db, q, inArray(listings.id, ids)), campus);
}

/**
 * One listing in the weekly digest: the share card's fields (shareCardLines,
 * which must not grow), its share link, and when it was posted. The same
 * shape for every audience; the distance is always from the approximate
 * area, as on the share card, because an email can be forwarded, and from
 * the campus the saved search measures from.
 */
export interface DigestListing {
  id: number;
  postedAt: string;
  price: number;
  pricePerRoom: number;
  priceBasis: PriceBasis;
  roomsAvailable: number;
  priceNegotiable: boolean;
  semesterLabel: string;
  bedrooms: number | null;
  bathrooms: number | null;
  roommates: number | null;
  distanceMi: number;
  shareUrl: string;
  thumb: string | null;
}

/**
 * A saved search's new listings for the weekly digest: exactly Browse's
 * query for the recipient's audience and those filters ("full" for a student,
 * "public" for a community account, so they get what their own Browse
 * shows), narrowed to listings posted in (since, until] and not the
 * recipient's own.
 */
export async function newBoardListings(
  db: DbOrTx,
  q: ListingQuery,
  opts: { audience: Audience; recipientId: string; since: Date; until: Date },
): Promise<DigestListing[]> {
  const narrow = and(gt(listings.postedAt, opts.since), lte(listings.postedAt, opts.until), ne(listings.userId, opts.recipientId))!;
  if (opts.audience === "full") {
    return (await boardListings(db, q, { viewerId: opts.recipientId, narrow })).map((d) => {
      const area = fuzzedArea(d.lat, d.lon);
      return {
        id: d.id,
        postedAt: d.postedAt,
        price: d.price,
        pricePerRoom: d.pricePerRoom,
        priceBasis: d.priceBasis,
        roomsAvailable: d.roomsAvailable,
        priceNegotiable: d.priceNegotiable,
        semesterLabel: d.semesterLabel,
        bedrooms: d.bedrooms,
        bathrooms: d.bathrooms,
        roommates: d.roommates,
        distanceMi: Math.round(milesFrom(campusOf(q), area.lat, area.lon) * 10) / 10,
        shareUrl: d.shareUrl,
        thumb: d.photos[0]?.thumb ?? null,
      };
    });
  }
  const rows = await publicBoardRows(db, q, narrow);
  const posted = new Map(rows.map((r) => [r.id, r.postedAt]));
  return (await project(db, rows, campusOf(q))).map((l) => ({
    id: l.id,
    postedAt: posted.get(l.id)!.toISOString(),
    price: l.price,
    pricePerRoom: l.pricePerRoom,
    priceBasis: l.priceBasis,
    roomsAvailable: l.roomsAvailable,
    priceNegotiable: l.priceNegotiable,
    semesterLabel: l.semesterLabel,
    bedrooms: l.bedrooms,
    bathrooms: l.bathrooms,
    roommates: l.roommates,
    distanceMi: l.distanceMi,
    shareUrl: shareUrl(l.id),
    thumb: l.photos[0]?.thumb ?? null,
  }));
}

/** One listing for a signed-out visitor, or null when it is not on the signed-out board (the page 404s). */
export async function publicListingById(db: DbOrTx, id: number): Promise<PublicListing | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const rows = await db
    .select(PUBLIC_COLUMNS)
    .from(listings)
    .where(and(eq(listings.id, id), audienceWhere("public")))
    .limit(1);
  const [l] = await project(db, rows);
  return l ?? null;
}

/** How many listings the signed-out board has, before any filter. */
export async function publicBoardCount(db: DbOrTx): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(listings)
    .where(audienceWhere("public"));
  return row?.n ?? 0;
}

/** Listings on the signed-in board that signed-out visitors cannot see: a count, nothing else. */
export async function signedInOnlyCount(db: DbOrTx): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(listings)
    .where(and(publicListingWhere(), not(publicAudienceWhere())));
  return row?.n ?? 0;
}

/** Ids of the signed-out board and the Eastern date each last changed ("2026-11-16"; never the time), for the sitemap. */
export async function publicSitemapEntries(db: DbOrTx): Promise<{ id: number; lastModified: string }[]> {
  const rows = await db
    .select({ id: listings.id, updatedAt: sql<Date>`greatest(${listings.updatedAt}, ${listings.postedAt})`.mapWith(listings.updatedAt) })
    .from(listings)
    .where(audienceWhere("public"))
    .orderBy(listings.id);
  return rows.map((r) => ({ id: r.id, lastModified: easternDate(r.updatedAt) }));
}
