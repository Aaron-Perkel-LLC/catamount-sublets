import { sql } from "drizzle-orm";
import { check, integer, pgTable, text } from "drizzle-orm/pg-core";
import { UNDELIVERABLE_REASON_VALUES } from "@/lib/undeliverable";
import { createdAt, inList } from "./helpers";

/**
 * Addresses our mail can't reach, from the mail provider's webhook
 * (src/server/services/mail-events.ts): a hard bounce, or a send the provider
 * suppressed. Keyed by the address, not an account, because the relay
 * delivers to a listing's contact email when it has one. A listing whose
 * poster can't be reached this way is off the board (posterReachableWhere in
 * src/server/data/visibility.ts) until the row goes: when the account signs
 * in again (a code arrived, so the mailbox works), when the admin clears it,
 * or, in effect, when the admin moves the account to a new address.
 */
export const undeliverableAddresses = pgTable(
  "undeliverable_addresses",
  {
    /** Lowercase, as the provider reported it. */
    address: text().primaryKey(),
    reason: text().notNull(),
    /** The provider's explanation (a bounce message, an SMTP reply), for the admin; trimmed to one line. */
    detail: text(),
    /** The provider's id of the message that bounced, to look it up there. */
    providerEmailId: text(),
    firstAt: createdAt(),
    lastAt: createdAt(),
    /** How many such events have come in for it. */
    events: integer().notNull().default(1),
  },
  (t) => [
    check("undeliverable_addresses_lowercase_check", sql`${t.address} = lower(${t.address})`),
    check("undeliverable_addresses_reason_check", inList(t.reason, UNDELIVERABLE_REASON_VALUES)),
  ],
);
