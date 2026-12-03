import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { listingEvents } from "@/db/schema";
import type { ViewerSegment } from "@/lib/viewer-segment";

/**
 * An event's viewer segment as SQL, for grouping. The one place the metrics
 * decide who a viewer was (see src/lib/viewer-segment.ts): the tier recorded
 * on the event, or for a row with none (written before migration 0017
 * filled them), anonymous when signed out and student otherwise, which is
 * what every signed-in account was then.
 */
export function segmentSql(): SQL<ViewerSegment> {
  return sql<ViewerSegment>`coalesce(${listingEvents.viewerTier}, case when ${listingEvents.signedOut} then 'anonymous' else 'student' end)`;
}
