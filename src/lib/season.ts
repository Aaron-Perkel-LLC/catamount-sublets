import { HOLIDAY } from "@/config/site";
import { easternDate, easternDeadlinePassed } from "./dates";

/**
 * Whether the holiday dressing is up: from the first instant of HOLIDAY.from
 * to the last of HOLIDAY.through, both Eastern days. Call it only where the
 * page renders per request (the two shells, the front page, the footer); a
 * prerendered page would keep whatever the build day said.
 */
export function holidaySeason(now: Date = new Date()): boolean {
  return easternDate(now) >= HOLIDAY.from && !easternDeadlinePassed(HOLIDAY.through, now);
}
