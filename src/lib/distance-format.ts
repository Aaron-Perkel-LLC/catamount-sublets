import { campusPoint, type CampusKey, DEFAULT_CAMPUS } from "./campus";

/** "0.4 mi from <campus name>": one decimal, as the legacy showed it, naming the campus measured from. */
export function formatMiles(miles: number, campus: CampusKey = DEFAULT_CAMPUS): string {
  return `${miles.toFixed(1)} mi from ${campusPoint(campus).name}`;
}
