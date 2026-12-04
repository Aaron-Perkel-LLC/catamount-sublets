import Link from "next/link";
import { NameForm } from "@/components/account/NameForm";
import { SavedSearches } from "@/components/account/SavedSearches";
import { getDb } from "@/db";
import { requireUser } from "@/server/auth";
import { getNames } from "@/server/data/names";
import { savedListingIds } from "@/server/data/saved-listings";
import { myAlerts } from "@/server/services/digest";
import { DeleteAccount } from "./delete-account";

/** The account: what we hold, and the way out. */
export default async function AccountPage() {
  const user = await requireUser("/account");
  const db = await getDb();
  const [names, alerts, savedIds] = await Promise.all([getNames(db, user.id), myAlerts(db, user.id), savedListingIds(db, user.id)]);
  const savedCount = savedIds.length;
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Account</h1>
        <p className="text-sm text-ink-2">
          Signed in as <strong className="text-ink">{user.email}</strong>
          {user.role === "admin" && <span className="ml-2 rounded-full bg-notice-tint px-2 py-0.5 text-xs font-bold text-notice-ink">Admin</span>}
        </p>
      </div>
      <section aria-labelledby="name-heading" className="flex flex-col gap-3">
        <div>
          <h2 id="name-heading" className="text-lg font-bold">
            Your name
          </h2>
          <p className="text-sm text-ink-2">Shown on your listing. Your contact details are on My post.</p>
        </div>
        <NameForm initial={names.prefill} next="/account" submitLabel="Save name" />
      </section>
      <section id="alerts" aria-labelledby="alerts-heading" className="flex scroll-mt-20 flex-col gap-3">
        <div>
          <h2 id="alerts-heading" className="text-lg font-bold">
            Alerts
          </h2>
          <p className="text-sm text-ink-2">Saved searches, and the weekly email of new listings that match them.</p>
        </div>
        <SavedSearches alerts={alerts} email={user.email} noEmail={alerts.stoppedEmail} />
      </section>
      <section id="saved" aria-labelledby="saved-heading" className="flex scroll-mt-20 flex-col gap-1">
        <h2 id="saved-heading" className="text-lg font-bold">
          Saved listings
        </h2>
        <p className="text-sm text-ink-2">
          {savedCount === 0 ? "None yet. Press the heart on a listing to keep it." : `${savedCount} saved.`}{" "}
          <Link href="/saved" className="link">
            {savedCount === 0 ? "Saved" : "See them"}
          </Link>
        </p>
      </section>
      <section aria-labelledby="data-heading" className="flex flex-col gap-1 text-sm text-ink-2">
        <h2 id="data-heading" className="text-lg font-bold text-ink">
          Your data
        </h2>
        <p>
          We keep your email, your listing, totals of views and contacts on it (never who), your saved searches, and the listings you saved.{" "}
          <Link href="/privacy" className="link">
            Privacy
          </Link>{" "}
          has the rest.
        </p>
      </section>
      <DeleteAccount email={user.email} />
    </section>
  );
}
