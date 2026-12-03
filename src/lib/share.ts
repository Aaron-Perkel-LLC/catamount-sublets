import { createHmac, timingSafeEqual } from "node:crypto";
import { SITE } from "@/config/site";
import { appUrl, isProductionEnv } from "@/env";
import { type CampusKey, DEFAULT_CAMPUS } from "./campus";
import { formatMiles } from "./distance-format";
import { type PriceBasis, sizeSummary } from "./options";
import { isMultiRoom, priceLines, roomsChip } from "./price";

/**
 * Public share links: /s/<id>-<token>. The token is derived, not stored:
 * the first ten hex characters of an HMAC over the listing id, so /s/1,
 * /s/2, /s/3 is not a public index of every listing. Links the old site
 * issued carry its token, which the migration stored on the listing
 * (listings.legacy_share_token); parseShareSlug accepts either, and new
 * links are always issued under this site's secret.
 */

export const SHARE_TOKEN_LENGTH = 10;
const SLUG = /^([0-9]{1,10})-([a-f0-9]{10})$/;

/** The site's signing secret: share tokens and actor keys derive from it, domain-separated. Links that work without a sign-in have their own (src/server/signed-link.ts). */
export function appSecret(): string {
  const s = process.env.APP_SECRET;
  if (s) return s;
  if (isProductionEnv()) throw new Error("APP_SECRET is not set");
  return "development-only-secret";
}

export function shareToken(id: number): string {
  return createHmac("sha256", appSecret()).update(`sublet:${id}`).digest("hex").slice(0, SHARE_TOKEN_LENGTH);
}

export function shareSlug(id: number): string {
  return `${id}-${shareToken(id)}`;
}

export function shareUrl(id: number): string {
  return `${appUrl()}/s/${shareSlug(id)}`;
}

/** The analytics actor key: a keyed hash of the user id, domain-separated from share tokens. */
export function actorKey(userId: string): string {
  return createHmac("sha256", appSecret()).update(`actor:${userId}`).digest("hex").slice(0, 16);
}

export interface ParsedSlug {
  id: number;
  token: string;
}

/** Shape only; the token is checked against the listing by verifyShareToken(). */
export function parseShareSlug(slug: string): ParsedSlug | null {
  const m = SLUG.exec(slug);
  if (!m) return null;
  const id = Number(m[1]);
  if (!Number.isInteger(id) || id <= 0) return null;
  return { id, token: m[2].toLowerCase() };
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** True for this site's token, or the one the old site issued for the same listing. */
export function verifyShareToken(id: number, token: string, legacyToken: string | null): boolean {
  if (same(token, shareToken(id))) return true;
  return legacyToken !== null && legacyToken.length === SHARE_TOKEN_LENGTH && same(token, legacyToken.toLowerCase());
}

/**
 * The share card's lines: on the share page's meta tags and painted into
 * the card. Price, semester, size (rooms sublet included) and distance from
 * campus (measured from the approximate area) — and nothing else. A
 * multi-room listing leads with its per-room price ("$800/room") and its
 * facts with the size chip, and the total when that is what the poster typed
 * ("Whole place · 4 BR · $3,200 total · …"); one room reads as it always has. A subset of PublicListing
 * (src/server/data/public-listings.ts), the whole public surface; it goes
 * out for signed-in-only listings too, so it must never grow towards it.
 * Adding a field here publishes it.
 */
export interface ShareCardLines {
  price: string;
  negotiable: boolean;
  semester: string;
  /** "2 bd · 1.5 ba · 1 roommate · 0.4 mi from <campus>"; a multi-room listing's size chip (and total) first. */
  facts: string;
  title: string;
  description: string;
}

export function shareCardLines(l: {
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
}, campus: CampusKey = DEFAULT_CAMPUS): ShareCardLines {
  const p = priceLines(l);
  const price = isMultiRoom(l) ? p.short : p.text;
  const total = isMultiRoom(l) && l.priceBasis === "total" ? `${p.main} total` : null;
  const facts = [roomsChip(l), total, sizeSummary(l), formatMiles(l.distanceMi, campus)].filter(Boolean).join(" · ");
  return {
    price,
    negotiable: l.priceNegotiable,
    semester: l.semesterLabel,
    facts,
    title: [price, l.semesterLabel, SITE.name].filter(Boolean).join(" · "),
    description: `${facts}. Sign in to see the listing.`,
  };
}
