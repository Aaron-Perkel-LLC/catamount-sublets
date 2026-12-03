/**
 * Addresses mail can't reach (src/server/services/mail-events.ts). Safe on
 * both sides: the admin's pages label them with these.
 *
 * - `bounce`: the receiving server refused it for good (a hard bounce: the
 *   mailbox is gone, as a school's is after graduation).
 * - `suppressed`: the mail provider wouldn't try, because the address is on
 *   its suppression list (an earlier hard bounce or a spam report).
 */
export const UNDELIVERABLE_REASONS = { bounce: "Bounced", suppressed: "Suppressed by Resend" } as const;
export type UndeliverableReason = keyof typeof UNDELIVERABLE_REASONS;
export const UNDELIVERABLE_REASON_VALUES = Object.keys(UNDELIVERABLE_REASONS) as UndeliverableReason[];

/** The provider's explanation as kept for the admin: one line, at most this long. */
export const UNDELIVERABLE_DETAIL_MAX = 500;
