import { CAMPUSES, type CampusKey, type SchoolKey } from "@/config/site";

export type { CampusKey };

export const CAMPUS_KEYS = CAMPUSES.map((c) => c.key) as readonly CampusKey[];

/** The default: what a saved search without `from=` means, and what share cards and listing pages measure from. */
export const DEFAULT_CAMPUS: CampusKey = CAMPUSES[0].key;

/** The query-string key for the campus (`from=<key>`). */
export const CAMPUS_PARAM = "from";

/** The cookie that remembers the viewer's last pick, read by the server to choose the default. */
export const CAMPUS_COOKIE = "campus";

export function campusPoint(key: CampusKey): (typeof CAMPUSES)[number] {
  return CAMPUSES.find((c) => c.key === key) ?? CAMPUSES[0];
}

export function isCampusKey(v: unknown): v is CampusKey {
  return typeof v === "string" && (CAMPUS_KEYS as readonly string[]).includes(v);
}

/** The campus a school's students start on, or the default. */
export function campusForSchool(school: SchoolKey | null | undefined): CampusKey {
  return CAMPUSES.find((c) => c.school === school)?.key ?? DEFAULT_CAMPUS;
}

/**
 * Which campus a request measures from: the URL's `from=` when there is one,
 * else the viewer's last pick (the cookie), else their school's, else the default.
 */
export function resolveCampus(explicit: CampusKey | undefined, cookie: string | undefined, school: SchoolKey | null | undefined): CampusKey {
  if (explicit) return explicit;
  if (isCampusKey(cookie)) return cookie;
  return campusForSchool(school);
}
