import { and, eq, exists, sql, type SQL } from "drizzle-orm";
import { campusPoint, type CampusKey, DEFAULT_CAMPUS } from "@/lib/campus";
import { listingPhotos, listings, listingSemesters, semesters, undeliverableAddresses, user } from "@/db/schema";
import type { Audience } from "@/lib/viewer";

/**
 * A listing is on the board when its semester is visible, its poster has
 * not taken it down, it has a photo, its poster is not banned, and mail to
 * the poster isn't bouncing. The rule
 * lives here, once, as query fragments: every query that shows listings to
 * students filters through publicListingWhere().
 *
 * A listing that runs for several semesters is visible while ANY of them is
 * active: a Summer and Fall listing stays up for Fall once Summer is
 * deactivated. (The legacy "code with no semesters row fails open" half is
 * gone: listing_semesters.semester_code is a foreign key now.)
 *
 * Every query that shows listings to students uses publicListingWhere().
 * visibleSemesterWhere() alone is for places that ask about semesters only:
 * the admin's "Hidden" flag and the Images tab.
 */
export function visibleSemesterWhere(): SQL {
  return exists(
    sql`(select 1 from ${listingSemesters} ls join ${semesters} sem on sem.code = ls.semester_code
         where ls.listing_id = ${listings.id} and sem.active)`,
  );
}

/** A listing with no photo is not on the board: a new listing goes live once its first photo is added. */
export function hasPhotoWhere(): SQL {
  return exists(sql`(select 1 from ${listingPhotos} lp where lp.listing_id = ${listings.id})`);
}

/**
 * A banned poster's listing comes off the board everywhere (it stays in the
 * database; unbanning puts it back). Until 16 Nov 2026 a ban only stopped
 * sign-in and the listing stayed up.
 */
export function posterNotBannedWhere(): SQL {
  return sql`not exists (select 1 from ${user} pu where pu.id = ${listings.userId} and coalesce(pu.banned, false))`;
}

/**
 * The address seekers reach the poster at: the listing's contact email when
 * it has one, else the account's. Lowercased, as undeliverable_addresses
 * stores it. The relay (relayTarget) sends to the same address.
 */
export function reachAddressSql(): SQL<string> {
  return sql<string>`coalesce(nullif(lower(btrim(${listings.contactEmail})), ''), (select ru.email from ${user} ru where ru.id = ${listings.userId}))`;
}

/**
 * A listing comes off the board while mail to its poster bounces (since 3
 * Dec 2026): a graduate's school mailbox closes, they can't sign in to take
 * it down, and every seeker who writes would get nothing back. It stays in
 * the database and returns by itself once the address works again (they sign
 * in, or the admin clears it or moves the account to a new address).
 */
export function posterReachableWhere(): SQL {
  return sql`not exists (select 1 from ${undeliverableAddresses} ua where ua.address = ${reachAddressSql()})`;
}

/**
 * On the public board too (signed-out visitors and community accounts): the
 * poster has not kept it to students, and its approximate area has been
 * worked out. A missing area keeps it off (fails closed). Always ANDed onto
 * publicListingWhere(); audienceWhere() does both.
 */
export function publicAudienceWhere(): SQL {
  // Parenthesised: drizzle's not() and friends splice a raw fragment in as is.
  return sql`(not ${listings.signedInOnly} and ${listings.areaLat} is not null and ${listings.areaLon} is not null)`;
}

export function publicListingWhere(): SQL {
  return and(visibleSemesterWhere(), eq(listings.status, "open"), hasPhotoWhere(), posterNotBannedWhere(), posterReachableWhere())!;
}

/**
 * What a query may show. "full": students and the admin (every board
 * listing, the true point). "public": signed-out visitors and community
 * accounts (public listings only, measured from the approximate area,
 * returned as PublicListing). Pages get it from viewerAudience(getViewer())
 * (src/server/viewer.ts), never from "is there a session".
 */
export type { Audience };

/** The board for an audience: publicListingWhere(), plus publicAudienceWhere() for "public". */
export function audienceWhere(audience: Audience): SQL {
  return audience === "public" ? and(publicListingWhere(), publicAudienceWhere())! : publicListingWhere();
}

/**
 * Miles from a campus (the viewer's pick; Waterman by default), as the legacy computed it in SQL: the spherical law of
 * cosines with a LEAST(1, …) guard so acos never sees 1.0000001 and returns
 * NULL. Double precision in, so no casts per row. For "public", it measures
 * from the area's center, so neither the filter nor the sort can be used to
 * close in on the true point.
 */
export function campusDistanceMiles(audience: Audience, campus: CampusKey = DEFAULT_CAMPUS): SQL<number> {
  const [pLat, pLon] = audience === "public" ? [listings.areaLat, listings.areaLon] : [listings.lat, listings.lon];
  const c = campusPoint(campus);
  const lat = sql`radians(${c.lat})`;
  const lon = sql`radians(${c.lon})`;
  return sql<number>`3959 * acos(least(1::double precision,
      cos(${lat}) * cos(radians(${pLat})) * cos(radians(${pLon}) - ${lon})
    + sin(${lat}) * sin(radians(${pLat}))))`;
}
