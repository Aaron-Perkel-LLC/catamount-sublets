import "server-only";
import { cookies } from "next/headers";
import { CAMPUS_COOKIE, type CampusKey, resolveCampus } from "@/lib/campus";
import { schoolOfDomain } from "@/lib/auth-allow";
import type { Viewer } from "@/server/viewer";

/**
 * The campus this request measures distance from: the URL's `from=`, else
 * the viewer's last pick (a cookie the filter bar sets), else their school's
 * (a student's address), else the default. No onboarding step: nobody is
 * asked, and the picker on Browse and Map changes it.
 */
export async function viewerCampus(viewer: Viewer, explicit: CampusKey | undefined): Promise<CampusKey> {
  if (explicit) return explicit;
  const cookie = (await cookies()).get(CAMPUS_COOKIE)?.value;
  const domain = viewer.user?.email.split("@")[1]?.toLowerCase();
  // Only a school address names a school; community and approved addresses get the default.
  const school = domain ? (schoolOfDomain(domain)?.key ?? null) : null;
  return resolveCampus(undefined, cookie, school);
}
