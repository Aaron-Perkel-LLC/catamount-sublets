"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { removeUnavailableSavedAction } from "@/server/actions/saved-listings";
import type { BoardListing } from "./board-listing";
import { ListingCard } from "./ListingCard";

/**
 * The Saved page's cards. A card whose heart is pressed off stays where it
 * is until the page is left, so a slip is one more press to undo.
 */
export function SavedGrid({ listings }: { listings: BoardListing[] }) {
  // The cards as the page first had them: a re-render of the page from the server (after any action) must not take the unsaved one away mid-visit.
  const [shown] = useState(listings);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {shown.map((l) => (
        <ListingCard key={l.id} listing={l} source="browse" />
      ))}
    </div>
  );
}

/** Saved listings that are off the person's board: how many, and a way to clear them. Which ones is never said. */
export function UnavailableSaved({ count, text }: { count: number; text: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-notice-line bg-notice-tint px-3 py-2 text-sm text-notice-ink sm:flex-row sm:items-center sm:justify-between">
      <p>
        {text}
        {failed && " That didn't go through; try again."}
      </p>
      <button
        type="button"
        className="btn-secondary shrink-0 self-start px-3 py-1.5 text-sm sm:self-auto"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setFailed(false);
            try {
              await removeUnavailableSavedAction();
              router.refresh();
            } catch {
              setFailed(true);
            }
          })
        }
      >
        {count === 1 ? "Remove it" : "Remove them"}
      </button>
    </div>
  );
}
