import type { Metadata } from "next";
import Link from "next/link";
import { CampusProvider } from "@/components/listings/campus-context";
import { ListingViewProvider } from "@/components/listings/listing-view";
import { SavedProvider } from "@/components/listings/saved";
import { SavedGrid, UnavailableSaved } from "@/components/listings/SavedGrid";
import { ACCESS, SITE } from "@/config/site";
import { getDb } from "@/db";
import { seesFullListings } from "@/lib/viewer";
import { requireUser } from "@/server/auth";
import { viewerCampus } from "@/server/campus";
import { getNames } from "@/server/data/names";
import { savedBoard } from "@/server/data/saved-listings";
import { getViewer, refOf } from "@/server/viewer";

export const metadata: Metadata = { title: `Saved · ${SITE.name}` };

/** Why some saves aren't shown. For a community account the two reasons are one sentence, so it doesn't say which. */
function unavailableText(n: number, full: boolean): string {
  const one = n === 1;
  const lead = one ? "1 place you saved" : `${n} places you saved`;
  const why = full
    ? `${one ? "isn't" : "aren't"} up right now`
    : `${one ? "isn't" : "aren't"} on the public board right now (taken down, or for ${ACCESS.audience} only)`;
  return `${lead} ${why}. ${one ? "It comes back here if it goes" : "They come back here if they go"} up again.`;
}

/**
 * The listings the person saved with the heart, newest save first, as the
 * same cards and views Browse has. What they hold is the viewer level's call
 * (savedBoard): the full listing for students and the admin, PublicListing
 * for a community account (CLAUDE.md rule 9). A saved listing that is not on
 * their board now is only counted, never named.
 */
export default async function SavedPage() {
  const user = await requireUser("/saved");
  const viewer = await getViewer();
  const ref = refOf(viewer);
  if (!ref.userId) return null; // requireUser() already redirected
  const db = await getDb();
  const full = seesFullListings(viewer.level);
  const campus = await viewerCampus(viewer, undefined);
  const [board, names] = await Promise.all([savedBoard(db, ref, campus), full ? null : getNames(db, user.id)]);
  const view = full ? { signature: user.name && user.name !== user.email.split("@")[0] ? user.name : null, isAdmin: user.role === "admin", email: user.email } : null;
  const relay = names ? { name: [names.first, names.last].filter(Boolean).join(" "), email: user.email } : null;

  return (
    <CampusProvider campus={campus}>
      <SavedProvider ids={board.listings.map((l) => l.id)}>
        <ListingViewProvider viewer={view} relay={relay}>
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="text-2xl font-bold">Saved</h1>
              <p className="text-sm text-ink-2">The places you saved with the heart. Only you can see this list; posters aren&apos;t told.</p>
            </div>
            {board.unavailable > 0 && <UnavailableSaved count={board.unavailable} text={unavailableText(board.unavailable, full)} />}
            {board.listings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-paper px-6 py-12 text-center">
                <p className="text-lg font-bold">{board.unavailable > 0 ? "Nothing else saved." : "Nothing saved yet."}</p>
                <p className="mt-1 text-ink-2">
                  Press the heart on a listing on{" "}
                  <Link href="/browse" className="link">
                    Browse
                  </Link>{" "}
                  or the{" "}
                  <Link href="/browse?view=map" className="link">
                    Map
                  </Link>{" "}
                  to keep it here.
                </p>
              </div>
            ) : (
              <SavedGrid listings={board.listings} />
            )}
          </section>
        </ListingViewProvider>
      </SavedProvider>
    </CampusProvider>
  );
}
