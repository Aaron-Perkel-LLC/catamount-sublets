import type { Metadata } from "next";
import Link from "next/link";
import { ACCESS, CAMPUSES, PUBLIC_AREA, SITE } from "@/config/site";
import { getDb } from "@/db";
import { landingBoard, type LandingBoard } from "@/server/data/landing";
import { holidaySeason } from "@/lib/season";
import { log } from "@/server/log";
import { viewerCampus } from "@/server/campus";
import { getViewer } from "@/server/viewer";
import { CAMPUS_PARAM, type CampusKey } from "@/lib/campus";
import { formatMoney } from "@/lib/format";
import { HolidayLights } from "@/components/holiday/HolidayLights";
import { HolidaySnow } from "@/components/holiday/HolidaySnow";
import { Mark } from "@/components/Mark";
import { SiteFooter } from "@/components/SiteFooter";

export const revalidate = 60;

export const metadata: Metadata = {
  title: SITE.name,
  description: SITE.description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: SITE.name,
    title: SITE.name,
    description: SITE.description,
    url: SITE.url,
    images: [{ url: `${SITE.url}/og-default.png`, width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image", title: SITE.name, description: SITE.description, images: [`${SITE.url}/og-default.png`] },
};

/** Tells Google the site's name for search results (schema.org WebSite on the home page). */
const WEBSITE_JSON_LD = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE.name,
  url: `${SITE.url}/`,
}).replace(/</g, "\\u003c");

/**
 * The front page: the pitch, a door for each side of a sublet (a search for
 * people looking, a post button for students leaving), and a board of what
 * is up right now. It must render through a database outage, so the board
 * is best-effort.
 */
export default async function LandingPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  let board: LandingBoard = { thumbs: [], count: 0, semesters: "", semesterChoices: [] };
  try {
    board = await landingBoard(await getDb());
  } catch (error) {
    log.error("landing.board_failed", error);
  }

  // The search starts on the campus Browse would measure from for this visitor.
  const campus = await viewerCampus(await getViewer(), undefined);

  // Rendered per request (it reads searchParams), so this is today, Eastern.
  const holiday = holidaySeason();

  return (
    // `relative isolate` is for the holiday snow, which falls behind everything here.
    <div className="relative isolate flex min-h-dvh flex-col">
      {holiday && <HolidaySnow />}
      {/* A data block, not a script: the CSP does not apply to it. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: WEBSITE_JSON_LD }} />
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5">
        <Link href="/" className="inline-flex items-center gap-2 text-lg font-bold text-lake">
          <Mark className="h-9 w-9" lights={holiday} /> {SITE.name}
        </Link>
        <Link href="/sign-in" className="btn-secondary py-2">
          Sign in
        </Link>
      </header>
      {holiday && <HolidayLights />}

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-14 px-4 pb-16">
        {deleted && (
          <p role="status" className="rounded-lg border border-included-line bg-included-tint px-3 py-2 text-sm text-included-ink">
            Your account and listing are gone. Thanks for using the site.
          </p>
        )}
        <section className="grid items-start gap-8 pt-4 md:grid-cols-[1.1fr_1fr] md:gap-10 md:pt-6">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-3">
              <h1 className="text-4xl leading-tight font-bold text-ink sm:text-5xl">Sublets near campus, in one place.</h1>
              <p className="text-lg text-ink-2">No fees, no ads, no brokers.</p>
            </div>

            {/* The two kinds of visitor each get a door that says what they can do, so nobody has to read a paragraph to find out. */}
            <div className="flex flex-col gap-3 rounded-2xl border-2 border-lake bg-paper p-5">
              <h2 className="text-xl font-bold">Looking for a place</h2>
              <p className="text-ink-2">Open to everyone. Message posters by signing in with any email.</p>
              <SearchForm semesters={board.semesterChoices} campus={campus} />
            </div>

            <div className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-5">
              <h2 className="text-xl font-bold">Leaving for a semester</h2>
              <p className="text-ink-2">
                For {ACCESS.audience}.{" "}
                <Link href="/request?kind=access" className="link">
                  No school email? Ask
                </Link>
              </p>
              <Link href="/sign-in?next=%2Fpost" className="btn-secondary py-3">
                Post your place
              </Link>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <Board board={board} />
            <p className="text-center text-sm text-ink-3">
              <Link href="/request?kind=school" className="link">
                Want {SITE.name} at your school? →
              </Link>
            </p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

/** Per-room price caps offered on the front page; Browse's slider does the fine tuning. */
const MAX_RENT_CHOICES = [700, 900, 1100, 1300] as const;

/**
 * A plain GET form onto Browse, so it works before any script loads and lands
 * on Browse's own query string (src/lib/listing-filters.ts). A price filter is
 * a range there, so a cap goes with min_price=0; Browse drops both when the
 * cap is left on Any.
 */
function SearchForm({ semesters, campus }: { semesters: { code: string; name: string }[]; campus: CampusKey }) {
  return (
    <form action="/browse" method="get" className="flex flex-col gap-2.5">
      <label className="flex flex-col gap-1 text-sm font-bold text-ink-2">
        Semester
        <select name="semester" defaultValue="" className="field font-normal">
          <option value="">Any semester</option>
          {semesters.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2.5">
        <label className="flex flex-col gap-1 text-sm font-bold text-ink-2">
          Rent per room
          <select name="max_price" defaultValue="" className="field font-normal">
            <option value="">Any</option>
            {MAX_RENT_CHOICES.map((n) => (
              <option key={n} value={n}>
                Up to {formatMoney(n)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-ink-2">
          Distance from
          <select name={CAMPUS_PARAM} defaultValue={campus} className="field font-normal">
            {CAMPUSES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <input type="hidden" name="min_price" value="0" />
      <button type="submit" className="btn-primary mt-1 py-3">
        Browse sublets
      </button>
    </form>
  );
}

/**
 * The board: a grid of current covers (from listings shown to signed-out
 * visitors only) with the live count. With too few covers for a grid, the
 * count and the sign-in line instead; a quiet card when the board is empty.
 */
function Board({ board }: { board: LandingBoard }) {
  if (board.count > 0 && board.thumbs.length < PUBLIC_AREA.landingMinThumbs) {
    return (
      <div className="flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-2xl bg-lake p-6 text-center text-paper shadow-lg">
        <p className="text-4xl font-bold">{board.count}</p>
        <p className="text-lg">
          listing{board.count === 1 ? "" : "s"} up now{board.semesters ? ` · ${board.semesters}` : ""}
        </p>
        <Link href="/sign-in?next=%2Fbrowse" className="rounded-lg bg-maple px-4 py-2 font-bold text-paper hover:opacity-90">
          Sign in to see them
        </Link>
      </div>
    );
  }
  return (
    <div className="relative overflow-hidden rounded-2xl bg-lake p-4 shadow-lg">
      {board.thumbs.length > 0 ? (
        <div className="grid grid-cols-3 gap-2">
          {board.thumbs.slice(0, 9).map((t, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={t} alt="" className="aspect-square w-full rounded-lg object-cover" loading={i < 3 ? "eager" : "lazy"} />
          ))}
        </div>
      ) : (
        <div className="flex aspect-[4/3] items-center justify-center text-paper/80">Nothing on the board yet.</div>
      )}
      <div className="absolute bottom-4 left-4 rounded-full bg-maple px-3 py-1 text-sm font-bold text-paper shadow">
        {board.count} listing{board.count === 1 ? "" : "s"} up now{board.semesters ? ` · ${board.semesters}` : ""}
      </div>
    </div>
  );
}
