import { z } from "zod";

/**
 * The admin's "Change email" (changeEmail in src/server/services/admin.ts):
 * the new address as typed. The form checks it with this before asking the
 * server; the server checks it again, then puts it through the sign-in rule.
 */
export const newAccountEmail = z.string().trim().toLowerCase().min(1, "Enter the new address.").max(254, "That address is too long.").email("That isn't an email address.");
