/**
 * Formatting. Addresses are stored short ("62 King Street, Burlington"): the
 * form stores the geocoder's short name, and formatAddress() is both how an
 * older long geocoder string is shown and how the one-off backfill shortened
 * the stored ones (src/server/data/address-backfill.ts). The pin (lat/lon),
 * never the text, is the location.
 */

const US_STATES: Record<string, string> = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO",
  Connecticut: "CT", Delaware: "DE", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID",
  Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA",
  Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS",
  Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ",
  "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH",
  Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC",
  "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT", Virginia: "VA",
  Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY", "District of Columbia": "DC",
};

/** A state's name or abbreviation, lower-cased → its abbreviation. */
const STATE_ABBR = new Map<string, string>();
for (const [name, abbr] of Object.entries(US_STATES)) {
  STATE_ABBR.set(name.toLowerCase(), abbr);
  STATE_ABBR.set(abbr.toLowerCase(), abbr);
}
// Towns inside the posting radius that share a state's name (Georgia and Washington, Vermont). Written out,
// they are always the town here: a listing cannot be in either state.
const TOWNS_NAMED_LIKE_STATES = new Set(["georgia", "washington"]);

// Counties a geocoder may name without the word ("Chittenden"). These three are not also towns within the
// posting radius, so the name in an address's tail can only be the county.
const COUNTIES_ONLY = new Set(["chittenden", "lamoille", "caledonia"]);
// These are towns too (Vermont's other counties, and New York's Clinton), so one is the county only when
// the town of the same name comes right before it ("Main Street, Franklin, Franklin, Vermont").
const COUNTIES_ALSO_TOWNS = new Set([
  "addison", "bennington", "clinton", "essex", "franklin", "grand isle", "orange", "orleans", "rutland", "washington", "windham", "windsor",
]);

/** "Vermont", "VT", or either with a ZIP in the same segment ("NY 12901") → the state's abbreviation. */
function stateOf(segment: string): string | null {
  const name = segment.replace(/\s+\d{5}(-\d{4})?$/, "").toLowerCase();
  return TOWNS_NAMED_LIKE_STATES.has(name) ? null : (STATE_ABBR.get(name) ?? null);
}

/** The address's comma segments without the administrative tail, and the state that tail named (if any). */
function stripTail(address: string): { parts: string[]; state: string | null } {
  const parts = address
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p !== "");
  let state: string | null = null;
  let namedCounty = false;
  while (parts.length > 1) {
    const last = parts[parts.length - 1];
    const isCountry = /^(united states|usa)$/i.test(last);
    const isZip = /^\d{5}(-\d{4})?$/.test(last);
    const named = stateOf(last);
    const isCounty = /\bCounty$/i.test(last);
    if (!(isCountry || isZip || named !== null || isCounty)) break;
    state ??= named;
    if (isCounty) namedCounty = true;
    parts.pop();
  }
  // A county named bare, as Photon does ("Maple Street, Burlington, Chittenden, Vermont, …"): dropped only
  // where a state followed it, no "… County" was already named, and a street and a town are left. A name
  // that is also a town stays unless the town itself precedes it; an extra county is harmless, a lost town is not.
  if (state !== null && !namedCounty && parts.length >= 3) {
    const last = parts[parts.length - 1].toLowerCase();
    const repeatsTown = last === parts[parts.length - 2].toLowerCase();
    if (COUNTIES_ONLY.has(last) || (COUNTIES_ALSO_TOWNS.has(last) && repeatsTown)) parts.pop();
  }
  return { parts, state };
}

/**
 * The short form of an address: the administrative tail trimmed off (the
 * country, a US ZIP, the state, any "… County" and a bare county before the
 * state) — trailing segments only, so a street called "County Road" survives.
 * A bare leading house number ("62, King Street") is joined to the street
 * (not to another number: "3, 62 King St" is somebody's own wording).
 * Shortening a short address changes nothing.
 */
export function formatAddress(address: string | null | undefined): string {
  const trimmed = (address ?? "").trim();
  if (trimmed === "") return "";
  const { parts } = stripTail(trimmed);
  if (parts.length === 0) return trimmed; // nothing but commas
  if (parts.length > 1 && /^\d+[a-zA-Z]?$/.test(parts[0]) && /^[^\d\s]/.test(parts[1])) {
    const number = parts.shift()!;
    parts[0] = `${number} ${parts[0]}`;
  }
  return parts.join(", ");
}

/** The state an address names in its tail, as an abbreviation ("VT", "NY"); null when it names none. */
export function addressState(address: string | null | undefined): string | null {
  return stripTail((address ?? "").trim()).state;
}

/** Text as compared when deciding whether an edit changed anything: trimmed, whitespace collapsed, case ignored. */
export function comparable(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

/** A geocoder result's structured address, as Nominatim and Photon shape it. */
export interface GeocodeAddress {
  house_number?: string;
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  hamlet?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
}

/**
 * A short address from structured fields: "62 King Street, Downtown,
 * Burlington". Falls back to formatAddress(displayName) when there is no road
 * (a point of interest carries its name only in the display string).
 */
export function shortAddressFromDetails(displayName: string, a: GeocodeAddress | null | undefined): string {
  if (!a || !a.road) return formatAddress(displayName);
  const parts = [`${a.house_number ?? ""} ${a.road}`.trim()];
  const area = a.neighbourhood ?? a.suburb ?? a.hamlet ?? "";
  const city = a.city ?? a.town ?? a.village ?? a.municipality ?? "";
  if (area !== "") parts.push(area);
  if (city !== "" && city.toLowerCase() !== area.toLowerCase()) parts.push(city);
  return parts.join(", ");
}

/**
 * Links to the place in Google Maps and Apple Maps, by the pin. A stored
 * address is short and names no state, so its text alone could resolve to
 * the same street in another town (a Plattsburgh listing must not open in
 * Vermont); the coordinates cannot. Apple shows the address as the pin's label.
 */
export function listingMapLinks(address: string, lat: number, lon: number): { google: string; apple: string } {
  const at = `${lat},${lon}`;
  return {
    google: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(at)}`,
    apple: `https://maps.apple.com/?ll=${at}&q=${encodeURIComponent(formatAddress(address))}`,
  };
}

/** "$1,200" — rent is shown without cents. */
export function formatMoney(amount: number): string {
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

/** "820 KB", "12.4 MB", "1.2 GB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[i]}`;
}
