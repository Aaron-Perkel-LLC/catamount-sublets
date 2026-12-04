import { type ListingQuery, parseListingQuery } from "./listing-filters";

/** Per-room price caps offered on the front page; Browse's slider does the fine tuning. */
export const MAX_RENT_CHOICES = [700, 900, 1100, 1300] as const;

/**
 * The front page's search as Browse reads it: the same parser as Browse's
 * URL, so the form, its live count and the page it opens can't disagree. A
 * price filter is a range there, so a cap goes with a floor of 0; no cap, no
 * price filter. Empty strings mean "any".
 */
export function landingSearchQuery(semester: string, maxPrice: string, campus?: string): ListingQuery {
  return parseListingQuery({ semester, min_price: maxPrice ? "0" : "", max_price: maxPrice, from: campus });
}

/** The key of one semester and cap choice in the front page's counts. */
export const landingCountKey = (semester: string, maxPrice: string) => `${semester}|${maxPrice}`;
