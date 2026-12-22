import type { Metadata } from "next";
import Link from "next/link";
import { ACCESS, LEGACY, SCHOOLS, SITE } from "@/config/site";
import { backHref } from "@/lib/back-link";
import { SITE_TIME_ZONE } from "@/lib/dates";

const DESCRIPTION = `Who ${SITE.name} is for: anyone can browse, any email can sign in to message posters, and ${ACCESS.audience} post. Plus how the site got here.`;

export const metadata: Metadata = {
  title: `About · ${SITE.name}`,
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
};

const longDate = (date: string) =>
  // Noon UTC is the same calendar day in Eastern time.
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: SITE_TIME_ZONE, month: "long", day: "numeric", year: "numeric" });

/** Who can do what, least to most: the three kinds of visitor getViewer() tells apart (the admin aside). */
const WHO = [
  {
    who: "Anyone",
    how: "No account needed",
    can: "Browse the sublets on the grid or the map: price, semester, size, photos and the rough area.",
  },
  {
    who: "Anyone with an email",
    how: "Sign in with any address",
    can: "Message posters through the site, save searches and get a weekly email of new sublets that match.",
  },
  {
    who: ACCESS.audience.replace(/^./, (c) => c.toUpperCase()),
    how: "Sign in with your school email",
    can: "Post your place, and see each listing in full: the address, the description and the poster's contact.",
  },
] as const;

/** The site's history, oldest first. Dates are in LEGACY (src/config/site.ts). */
const HISTORY: readonly { when: string; date?: string; title: string; body: string }[] = [
  {
    when: LEGACY.started.replace(/^./, (c) => c.toUpperCase()),
    title: LEGACY.name,
    body: `The site began in ${LEGACY.started} as ${LEGACY.name}, hosted on the university's own web servers. You signed in with your ${SCHOOLS[0].name} login, so only ${SCHOOLS[0].name} students could see a listing or post one.`,
  },
  {
    when: longDate(LEGACY.movedOn),
    date: LEGACY.movedOn,
    title: `${LEGACY.name} moves to its own address`,
    body: "It moved off the university's servers with a new name, rebuilt from scratch. Listings came along, and signing in became a one-time code sent to your school email.",
  },
  {
    when: longDate(LEGACY.publicBrowsingOn),
    date: LEGACY.publicBrowsingOn,
    title: "Browsing opens to everyone",
    body: "Anyone could now look through the listings without signing in, seeing the price, photos and a rough area, never the address or who posted.",
  },
  {
    when: longDate(LEGACY.openedUpOn),
    date: LEGACY.openedUpOn,
    title: `${SCHOOLS[1].name} joins, and any email can sign in`,
    body: `${SCHOOLS[1].name} students can post, just like at ${SCHOOLS[0].name}. Everyone else can sign in with any email to message posters and save searches.`,
  },
  {
    when: longDate(LEGACY.renamedOn),
    date: LEGACY.renamedOn,
    title: `The site becomes ${SITE.name}`,
    body: `A new name and a new address, ${SITE.domain}. Nothing else changed: accounts, listings, saved places and saved searches all came along, and old links still work.`,
  },
];

/** Who the site is for and how it got here, for the visitor who isn't sure it's meant for them. */
export default async function AboutPage({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  const { from } = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-10 px-4 py-10">
      <div className="flex flex-col gap-6">
        <Link href={backHref(from)} className="text-sm font-bold text-lake">
          ← {SITE.name}
        </Link>
        <div className="flex flex-col gap-3">
          <h1 className="text-3xl font-bold">About</h1>
          <p className="text-lg text-ink-2">
            {SITE.name} is a free board of sublets near campus in Burlington, posted by students who are leaving for a semester. No fees,
            no ads, no brokers.
          </p>
        </div>
      </div>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-bold">Who it&apos;s for</h2>
        <ol className="flex flex-col gap-3">
          {WHO.map((w) => (
            <li key={w.who} className="flex flex-col gap-1 rounded-2xl border border-line bg-paper p-5">
              <h3 className="text-lg font-bold">{w.who}</h3>
              <p className="text-sm font-bold text-lake">{w.how}</p>
              <p className="text-ink-2">{w.can}</p>
            </li>
          ))}
        </ol>
        <p className="text-ink-2">
          Posting is kept to students so every listing comes from a verified student. Not a student but have a place near
          campus?{" "}
          <Link href="/request?kind=access" className="link">
            Ask to post
          </Link>
          . At another school?{" "}
          <Link href="/request?kind=school" className="link">
            Ask for {SITE.name} there
          </Link>
          .
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/browse" className="btn-primary flex-1 py-3 text-center">
            Browse sublets
          </Link>
          <Link href="/sign-in?next=%2Fpost" className="btn-secondary flex-1 py-3 text-center">
            Post your place
          </Link>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-bold">How it got here</h2>
        <ol className="flex flex-col gap-6 border-l-2 border-line pl-5">
          {HISTORY.map((h) => (
            <li key={h.title} className="flex flex-col gap-1">
              <p className="text-sm text-ink-3">{h.date ? <time dateTime={h.date}>{h.when}</time> : h.when}</p>
              <h3 className="text-lg font-bold">{h.title}</h3>
              <p className="text-ink-2">{h.body}</p>
            </li>
          ))}
        </ol>
        <p className="text-ink-2">
          Smaller changes are on{" "}
          <Link href="/whats-new" className="link">
            What&apos;s new
          </Link>
          .
        </p>
      </section>

      <section className="flex flex-col gap-3 text-ink-2">
        <h2 className="text-xl font-bold text-ink">Who runs it</h2>
        <p>
          {SITE.name} is built and run by{" "}
          <a href={SITE.authorUrl} className="link">
            {SITE.author}
          </a>{" "}
          in {SITE.operatorLocation}. Questions, or something wrong with a listing? Email{" "}
          <a href={`mailto:${SITE.supportEmail}`} className="link">
            {SITE.supportEmail}
          </a>
          . What the site keeps and who sees it is on the{" "}
          <Link href="/privacy" className="link">
            privacy page
          </Link>
          .
        </p>
        <p className="text-sm text-ink-3">{SITE.disclaimer}</p>
      </section>
    </main>
  );
}
