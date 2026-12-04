"use client";

import { Bed, Calendar, Mail, MapPin, Pencil, Phone, Share2, UserRound, Users, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type MouseEvent, useEffect, useRef, useState, type ReactNode } from "react";
import { formatMiles } from "@/lib/distance-format";
import { priceLines, roomsChip } from "@/lib/price";
import type { EventSource } from "@/lib/options";
import type { ListingDto } from "@/server/data/listings";
import { useCampus } from "./campus-context";
import { ContactPanel } from "./ContactPanel";
import { useShareSheet } from "@/components/share/share-sheet";
import { UtilitiesAndAmenities } from "./facts";
import { Gallery } from "./Gallery";
import { PriceTag } from "./PriceTag";
import type { Viewer } from "./listing-view";
import { SaveButton } from "./saved";

function prefersAppleMaps(): boolean {
  return typeof navigator !== "undefined" && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
}

/**
 * The listing view. A centered dialog on a desktop; at phone widths a
 * full-screen sheet whose top bar (close, share) and bottom bar (price,
 * Message, Call) stay put while the photos and details scroll between them.
 */
export function ListingModal({
  listing,
  source,
  viewer,
  onClose,
  actions,
}: {
  listing: ListingDto;
  source: EventSource;
  viewer: Viewer;
  onClose: () => void;
  actions?: ReactNode;
}) {
  const router = useRouter();
  const campus = useCampus();
  const [panel, setPanel] = useState<"email" | "phone" | null>(null);
  const { open: openShare } = useShareSheet();
  const share = () => openShare({ url: listing.shareUrl, price: priceLines(listing).short, semester: listing.semesterLabel, listingId: listing.id, source });
  const dialog = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  // The provider keys this component by listing id, so a new listing is a
  // fresh mount: panel state resets by itself and focus starts on Close.
  useEffect(() => {
    closeBtn.current?.focus();
  }, []);

  // Escape closes; Tab stays inside the dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Tab" && dialog.current) {
        const focusable = dialog.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // The admin's way to the poster's page: close the view first (its history entry has to be popped, or the page lands under it), then go.
  const toPoster = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const go = () => router.push(`/admin/listings/${listing.id}/poster`);
    const pushed = Boolean(history.state?.listing);
    if (pushed) window.addEventListener("popstate", go, { once: true });
    onClose();
    if (!pushed) go();
  };

  const price = <PriceTag listing={listing} />;
  const chip = roomsChip(listing);

  // Only the distance up here: the semester and the size have their own rows below.
  const facts = formatMiles(listing.distanceMi, campus);
  const useApple = prefersAppleMaps();
  const canContact = !listing.isMine;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={`Listing at ${listing.shortAddress}`}
        className="flex h-dvh w-full flex-col overflow-hidden bg-paper sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-xl sm:shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-line px-3 py-2 sm:hidden">
          <button ref={closeBtn} type="button" onClick={onClose} aria-label="Close listing" className="rounded-lg p-2 hover:bg-line-light">
            <X aria-hidden />
          </button>
          <button type="button" aria-label="Share this listing" className="rounded-lg p-2 hover:bg-line-light" onClick={share}>
            <Share2 aria-hidden />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {panel ? (
            <div className="p-4 sm:p-6">
              <ContactPanel key={panel} listing={listing} kind={panel} source={source} viewer={viewer} onBack={() => setPanel(null)} />
            </div>
          ) : (
            <>
              <div className="relative">
                <Gallery photos={listing.photos} alt={`Photo of ${listing.shortAddress}`} />
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close listing"
                  className="absolute left-2 top-2 hidden rounded-full bg-ink/70 p-1.5 text-paper hover:bg-ink sm:block"
                >
                  <X aria-hidden />
                </button>
              </div>
              <div className="flex flex-col gap-4 p-4 sm:p-6">
                {actions}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    {price}
                    <p className="text-sm text-ink-2">{facts}</p>
                    <p className="text-sm text-ink-3">
                      Posted by{" "}
                      {viewer.isAdmin ? (
                        <a href={`/admin/listings/${listing.id}/poster`} className="underline underline-offset-2 hover:text-lake" onClick={toPoster}>
                          {listing.posterName ?? "the poster"}
                        </a>
                      ) : (
                        (listing.posterName ?? "the poster")
                      )}{" "}
                      · {listing.postedAgo}
                    </p>
                    {listing.confirmedAvailable && <p className="text-sm font-bold text-included-ink">Confirmed available {listing.confirmedAvailable}</p>}
                  </div>
                  {/* On a phone, Share is in the top bar and Message/Call in the bar at the bottom: one of each. */}
                  <div className="flex flex-wrap gap-2">
                    {canContact && (
                      <button type="button" className="btn-primary hidden gap-2 px-3 py-2 text-sm sm:inline-flex" onClick={() => setPanel("email")}>
                        <Mail className="h-4 w-4" aria-hidden /> Message
                      </button>
                    )}
                    {canContact && listing.hasPhone && (
                      <button type="button" className="btn-primary hidden gap-2 px-3 py-2 text-sm sm:inline-flex" onClick={() => setPanel("phone")}>
                        <Phone className="h-4 w-4" aria-hidden /> Call
                      </button>
                    )}
                    {canContact && <SaveButton listingId={listing.id} variant="button" />}
                    <button type="button" className="btn-secondary hidden gap-2 px-3 py-2 text-sm sm:inline-flex" onClick={share}>
                      <Share2 className="h-4 w-4" aria-hidden /> Share
                    </button>
                    {listing.isMine && (
                      <Link href="/post" className="btn-secondary gap-2 px-3 py-2 text-sm">
                        <Pencil className="h-4 w-4" aria-hidden /> Edit
                      </Link>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-2 text-ink-2">
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span>
                      {listing.shortAddress}{" "}
                      <a
                        href={useApple ? listing.appleMapsUrl : listing.mapsUrl}
                        target="_blank"
                        rel="noopener"
                        className="link text-sm"
                      >
                        {useApple ? "Open in Maps" : "Open in Google Maps"}
                      </a>
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 shrink-0" aria-hidden />
                    {listing.semesterLabel}
                  </p>
                  {(chip || listing.sizeSummary || listing.roommateGenderLabel || listing.roommatePreferenceLabel) && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      {(chip || listing.sizeSummary) && (
                        <span className="inline-flex items-center gap-1.5">
                          <Bed className="h-4 w-4" aria-hidden /> {[chip, listing.sizeSummary].filter(Boolean).join(" · ")}
                        </span>
                      )}
                      {listing.roommateGenderLabel && (
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-4 w-4" aria-hidden /> Currently: {listing.roommateGenderLabel}
                        </span>
                      )}
                      {listing.roommatePreferenceLabel && (
                        <span className="inline-flex items-center gap-1.5 text-notice-ink">
                          <UserRound className="h-4 w-4" aria-hidden /> Hoping to sublet to: {listing.roommatePreferenceLabel}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <p className="whitespace-pre-line text-ink">{listing.description || "No description provided."}</p>

                <UtilitiesAndAmenities utilities={listing.utilities} utilityCost={listing.utilityCost} amenities={listing.amenities} />
              </div>
            </>
          )}
        </div>

        {canContact && !panel && (
          <div className="flex items-center justify-between gap-3 border-t border-line bg-paper px-4 py-3 sm:hidden">
            {price}
            <div className="flex gap-2">
              <button type="button" className="btn-primary gap-2 px-3 py-2 text-sm" onClick={() => setPanel("email")}>
                <Mail className="h-4 w-4" aria-hidden /> Message
              </button>
              {listing.hasPhone && (
                <button type="button" className="btn-primary gap-2 px-3 py-2 text-sm" onClick={() => setPanel("phone")}>
                  <Phone className="h-4 w-4" aria-hidden /> Call
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
