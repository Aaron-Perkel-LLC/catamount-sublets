import { index, integer, pgTable, primaryKey, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { createdAt } from "./helpers";
import { listings } from "./listings";

/**
 * Listings someone saved (the heart on a card): one row per person and
 * listing, theirs alone to see. Unlike listing_events this is tied to the
 * listing: deleting the listing or the account takes the row with it. A
 * listing that is only off the board (paused, taken, its semester over) keeps
 * its rows, so it is back on the person's Saved page if it goes up again.
 * The cap per person (LIMITS.savedListingsMax) is kept by the data layer.
 */
export const savedListings = pgTable(
  "saved_listings",
  {
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    listingId: integer()
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.listingId] }), index("saved_listings_listing_idx").on(t.listingId)],
);
