import { eq } from "drizzle-orm";
import Link from "next/link";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AnnouncementBanner } from "@/components/AnnouncementBanner";
import { HolidayLights } from "@/components/holiday/HolidayLights";
import { Mark } from "@/components/Mark";
import { MobileNav } from "@/components/MobileNav";
import { NoticePopup } from "@/components/notices/NoticeDialog";
import { NoticeMarkdown } from "@/components/notices/NoticeMarkdown";
import { AccountLink, NavLinks } from "@/components/NavLinks";
import { ShareSheetProvider } from "@/components/share/share-sheet";
import { SiteFooter } from "@/components/SiteFooter";
import { SITE } from "@/config/site";
import { getDb } from "@/db";
import { listings } from "@/db/schema";
import { signOutAction } from "@/server/actions/auth";
import type { SessionUser } from "@/server/auth";
import { getNames } from "@/server/data/names";
import { noticeFor } from "@/server/data/notices";
import { log } from "@/server/log";
import { getSetting } from "@/server/data/settings";
import { easternGreeting } from "@/lib/dates";
import { holidaySeason } from "@/lib/season";
import { canPost as levelCanPost, seesFullListings, viewerLevelOf } from "@/lib/viewer";

/**
 * The signed-in frame: the welcome-name gate, the header with the person's
 * links and a greeting, the announcement, the share sheet, and any popup notice for them. Used by (app), which
 * requires a session, and by (board) when there is one.
 */
export async function AppShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  const db = await getDb();
  const level = viewerLevelOf(user);
  const canPost = levelCanPost(level);
  // Every signed-in page waits for these, so they go to the database together, not one after another.
  // The notice needs to know whether the person has a listing, so it starts as soon as that answer is in.
  const hasListing = db
    .select({ id: listings.id })
    .from(listings)
    .where(eq(listings.userId, user.id))
    .limit(1)
    .then((rows) => rows.length > 0);
  const [names, listed, announcement, notice] = await Promise.all([
    getNames(db, user.id),
    hasListing,
    getSetting(db, "announcement"),
    // Only a notice whose audience takes this person in is ever sent (rendered here, on the server).
    hasListing
      .then((has) => noticeFor(db, { kind: "signed-in", userId: user.id, hasListing: has, community: !seesFullListings(level) }))
      .catch((e: unknown) => {
        log.error("notice.lookup_failed", e); // best effort: a broken popup never takes the page down
        return null;
      }),
  ]);
  // Everyone has a first and last name on file before they do anything else (8 Oct 2026).
  if (!names.complete) {
    const here = (await headers()).get("x-pathname") ?? "/browse";
    redirect(`/welcome?next=${encodeURIComponent(here)}`);
  }
  // On the server, in Eastern time (src/lib/dates.ts): nothing for the browser to compute differently.
  const greeting = easternGreeting(new Date(), names.first);
  const holiday = holidaySeason();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="relative border-b border-line bg-paper">
        <nav className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 md:gap-6" aria-label="Main">
          <Link href="/browse" className="inline-flex shrink-0 items-center gap-2 text-lg font-bold text-lake">
            <Mark className="h-8 w-8 md:h-9 md:w-9" lights={holiday} /> {SITE.name}
          </Link>
          <Suspense>
            <NavLinks isAdmin={user.role === "admin"} hasListing={listed} canPost={canPost} />
          </Suspense>
          {/* Desktop: the greeting (plain text, from 1024 px where it fits), Account, Sign out. Phone: the menu (MobileNav), which has Account and Sign out. */}
          <div className="ml-auto hidden min-w-0 items-center gap-3 self-stretch text-sm md:flex">
            <span className="hidden min-w-0 max-w-[16rem] truncate text-ink-3 lg:block" title={greeting}>
              {greeting}
            </span>
            <Suspense>
              <AccountLink />
            </Suspense>
            <form action={signOutAction} className="shrink-0">
              <button type="submit" className="link whitespace-nowrap">
                Sign out
              </button>
            </form>
          </div>
          <Suspense>
            <MobileNav isAdmin={user.role === "admin"} hasListing={listed} canPost={canPost} signOut={signOutAction} />
          </Suspense>
        </nav>
      </header>
      {/* Students' frame only: signed-out visitors (PublicShell) don't get it, and a community account sees what they see. */}
      {seesFullListings(level) && <AnnouncementBanner announcement={announcement} />}
      {/* Below the banner, so the lights hang from the last bar over the page, not in a gap between two bars. */}
      {holiday && <HolidayLights />}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <ShareSheetProvider>{children}</ShareSheetProvider>
      </main>
      <SiteFooter />
      {notice && (
        <NoticePopup notice={notice} signedIn>
          <NoticeMarkdown markdown={notice.bodyMd} />
        </NoticePopup>
      )}
    </div>
  );
}
