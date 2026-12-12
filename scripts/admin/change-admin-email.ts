/**
 * Move an admin account to a new address. Admin → person → Change email
 * refuses an admin on purpose (changeEmail in src/server/services/admin.ts),
 * so this is the one way to do it. The account keeps its id, so its listing,
 * saved places, saved searches and history all stay. Dry run by default.
 *
 *   npm run change-admin-email -- old@example.com new@example.com
 *   npm run change-admin-email -- old@example.com new@example.com --apply
 *
 * The new address must also be in NEXT_PUBLIC_ADMIN_EMAILS of the deployment
 * (an admin address is not a school address, so the sign-in rule only lets
 * it in by that list), or the account can't sign in afterwards. Don't sign
 * in with the new address before running this: that would create a second,
 * ordinary account under it, and this script would then refuse.
 *
 * Like Change email, a listing contact email equal to the old address is
 * cleared, so seekers are sent to the account's (new) address. Against
 * production this is a production write: run it only on an explicit go-ahead.
 */
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "../../src/db";
import { listings, user } from "../../src/db/schema";
import { newAccountEmail } from "../../src/lib/email-change";

async function main() {
  const [from, to] = process.argv.slice(2).filter((a) => !a.startsWith("--")).map((a) => a.trim().toLowerCase());
  const apply = process.argv.includes("--apply");
  if (!from || !to) throw new Error("usage: change-admin-email <current-address> <new-address> [--apply]");
  const next = newAccountEmail.safeParse(to);
  if (!next.success) throw new Error(next.error.issues[0]?.message ?? "That isn't an email address.");
  if (next.data === from) throw new Error("That's already the address.");

  const db = await getDb();
  const [found] = await db.select({ id: user.id, role: user.role }).from(user).where(eq(user.email, from));
  if (!found) throw new Error("No account has the current address.");
  if (found.role !== "admin") throw new Error("That account is not an admin. Use Admin → the person → Change email.");
  const [taken] = await db.select({ id: user.id }).from(user).where(eq(user.email, next.data));
  if (taken) throw new Error("Another account already uses the new address. Delete that one first (npm run delete-user).");
  const contact = await db.select({ id: listings.id }).from(listings).where(and(eq(listings.userId, found.id), sql`lower(trim(${listings.contactEmail})) = ${from}`));

  console.log(`admin account ${found.id}: address changes${contact.length ? `; listing #${contact[0]!.id}'s contact email (the old address) is cleared` : ""}`);
  if (!apply) {
    console.log("dry run; add --apply to change it.");
    return;
  }
  await db.transaction(async (tx) => {
    await tx.update(user).set({ email: next.data, emailVerified: true, updatedAt: new Date() }).where(and(eq(user.id, found.id), eq(user.role, "admin")));
    if (contact.length) await tx.update(listings).set({ contactEmail: null }).where(eq(listings.userId, found.id));
  });
  console.log("changed. Sign in with the new address.");
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
