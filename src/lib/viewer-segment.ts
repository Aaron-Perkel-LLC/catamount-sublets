/**
 * How the admin's metrics split viewers: by the tier the activity log records
 * (listing_events.viewer_tier, phase 31). Anonymous and community viewers both
 * see the public board, so they are the light and dark step of one hue;
 * students, who see everything and can contact posters, are the other hue.
 * Change this list and segmentSql() in src/server/data/viewer-segment.ts,
 * nothing else.
 */
export const VIEWER_SEGMENTS = [
  { key: "anonymous", label: "Signed out", color: "var(--color-chart-lake-soft)" },
  { key: "community", label: "Community", color: "var(--color-chart-lake)" },
  { key: "student", label: "Students", color: "var(--color-chart-maple)" },
] as const;

export type ViewerSegment = (typeof VIEWER_SEGMENTS)[number]["key"];
export type BySegment = Record<ViewerSegment, number>;

export function emptySegments(): BySegment {
  return Object.fromEntries(VIEWER_SEGMENTS.map((s) => [s.key, 0])) as BySegment;
}
