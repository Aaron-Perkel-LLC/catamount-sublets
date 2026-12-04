import Link from "next/link";
import { Suspense } from "react";
import { SITE } from "@/config/site";
import { CHANGELOG } from "@/content/changelog";
import { easternDate, easternYear } from "@/lib/dates";
import { holidaySeason } from "@/lib/season";
import { latestMarker } from "@/lib/whats-new";
import { HolidaySnowbank } from "./holiday/HolidaySnowbank";
import { AboutLink, PrivacyLink, WhatsNewLink } from "./WhatsNew";

/**
 * The footer on the front page and every signed-in page, in two lines: the
 * copyright with the about, contact, privacy and What's new links, then the disclaimer. What is
 * counted and who sees it is on the privacy page. In the holiday season a
 * snowbank sits on top of it and the footer is the white field under it.
 */
export function SiteFooter() {
  // Every frame with this footer renders per request, so this is today (Eastern); only the marker goes to the browser.
  const today = easternDate(new Date());
  const holiday = holidaySeason();
  const link = "font-bold text-lake hover:underline";
  return (
    <>
      {holiday && <HolidaySnowbank />}
      <footer className={`px-4 py-6 text-center text-xs leading-5 text-ink-3 ${holiday ? "bg-paper" : "border-t border-line"}`}>
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-1.5">
          <p className="flex flex-wrap items-center justify-center gap-x-1.5">
            <span>
              {SITE.name} · © {easternYear()}{" "}
              <a href={SITE.operatorUrl} className={link}>
                {SITE.operator}
              </a>
            </span>
            {/* On a phone the links wrap as one pair under the copyright, not one word at a time. */}
            <span aria-hidden className="hidden sm:inline">
              ·
            </span>
            <span className="whitespace-nowrap">
              {/* These three carry the current page as ?from= (they read the URL), so the page they open links back here. */}
              <Suspense
                fallback={
                  <Link href="/about" className={link}>
                    About
                  </Link>
                }
              >
                <AboutLink className={link} />
              </Suspense>{" "}
              ·{" "}
              <a href={`mailto:${SITE.supportEmail}`} className={link}>
                Contact
              </a>{" "}
              ·{" "}
              <Suspense
                fallback={
                  <Link href="/privacy" className={link}>
                    Privacy
                  </Link>
                }
              >
                <PrivacyLink className={link} />
              </Suspense>{" "}
              ·{" "}
              <Suspense
                fallback={
                  <Link href="/whats-new" className={link}>
                    What&apos;s new
                  </Link>
                }
              >
                <WhatsNewLink latest={latestMarker(CHANGELOG, today)} today={today} className={link} />
              </Suspense>
            </span>
          </p>
          <p>{SITE.disclaimer}</p>
          <p>
            Neighborhood borders from{" "}
            <a href="https://www.openstreetmap.org/copyright" className={link}>
              © OpenStreetMap contributors
            </a>
            .
          </p>
        </div>
      </footer>
    </>
  );
}
