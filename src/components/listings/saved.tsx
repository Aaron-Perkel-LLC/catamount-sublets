"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ACCESS } from "@/config/site";
import { signInToSave } from "@/lib/saved-listings";
import { setSavedAction } from "@/server/actions/saved-listings";

interface SavedApi {
  isSaved: (id: number) => boolean;
  /** Flip the heart. Signed out, it opens the sign-in prompt instead. */
  toggle: (id: number) => void;
  /** Save (never unsave): what Browse does on the way back from the sign-in prompt. */
  save: (id: number) => void;
}

const Ctx = createContext<SavedApi | null>(null);

/**
 * The hearts on a page. `ids` is what the person has saved, or null for a
 * signed-out visitor, whose first press of a heart asks them to sign in
 * (and Browse saves the listing when they come back). A press shows at once
 * and is put back, with a line saying why, if the save didn't go through.
 * Pages without this provider (the admin's) show no hearts.
 */
export function SavedProvider({ ids, children }: { ids: number[] | null; children: ReactNode }) {
  const signedIn = ids !== null;
  const [saved, setSaved] = useState<ReadonlySet<number>>(() => new Set(ids ?? []));
  const [prompt, setPrompt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The latest press per listing: a slow answer to an earlier press never undoes a later one.
  const latest = useRef(new Map<number, number>());

  const set = useCallback((id: number, want: boolean) => {
    const turn = (latest.current.get(id) ?? 0) + 1;
    latest.current.set(id, turn);
    const apply = (on: boolean) =>
      setSaved((prev) => {
        const next = new Set(prev);
        if (on) next.add(id);
        else next.delete(id);
        return next;
      });
    setError(null);
    apply(want);
    setSavedAction({ listingId: id, saved: want }).then(
      (r) => {
        if (latest.current.get(id) !== turn || r.ok) return;
        apply(!want);
        setError(r.error);
      },
      () => {
        if (latest.current.get(id) !== turn) return;
        apply(!want);
        setError(want ? "That didn't save. Check your connection and try again." : "That wasn't removed. Check your connection and try again.");
      },
    );
  }, []);

  const api = useMemo<SavedApi>(
    () => ({
      isSaved: (id) => saved.has(id),
      toggle: (id) => (signedIn ? set(id, !saved.has(id)) : setPrompt(id)),
      save: (id) => {
        if (signedIn && !saved.has(id)) set(id, true);
      },
    }),
    [saved, signedIn, set],
  );

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 6000);
    return () => clearTimeout(t);
  }, [error]);

  return (
    <Ctx.Provider value={api}>
      {children}
      {prompt !== null && <SignInToSave id={prompt} onClose={() => setPrompt(null)} />}
      <p role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex justify-center px-4 empty:hidden">
        {error && <span className="pointer-events-auto rounded-lg bg-ink px-4 py-2 text-sm text-paper shadow-lg">{error}</span>}
      </p>
    </Ctx.Provider>
  );
}

/** The hearts' state, or null on a page that has none. */
export function useSaved(): SavedApi | null {
  return useContext(Ctx);
}

/** The signed-out prompt: over the listing view if one is open; Escape or a press outside closes it. */
function SignInToSave({ id, onClose }: { id: number; onClose: () => void }) {
  const signIn = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    signIn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Before the listing view's own Escape handler, so only this closes.
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      if (before && document.contains(before)) before.focus();
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/60 p-4 sm:items-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="save-prompt-title" className="flex w-full max-w-sm flex-col gap-3 rounded-xl bg-paper p-5 shadow-xl">
        <h2 id="save-prompt-title" className="flex items-center gap-2 text-lg font-bold text-ink">
          <Heart className="h-5 w-5 fill-maple text-maple" aria-hidden /> Sign in to save this place
        </h2>
        <p className="text-sm text-ink-2">
          Keep the places you like in one list and come back to them from any device. Any email works; {ACCESS.schools} students also see addresses and contact details.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link ref={signIn} href={signInToSave(id)} className="btn-primary px-4 py-2 text-sm">
            Sign in and save
          </Link>
          <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={onClose}>
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * The heart. "card": a round button in the corner of a card's photo, which
 * must not open the card. "button": labelled, in a listing view. Renders
 * nothing where the page has no hearts.
 */
export function SaveButton({ listingId, variant }: { listingId: number; variant: "card" | "button" }) {
  const saved = useSaved();
  if (!saved) return null;
  const on = saved.isSaved(listingId);
  const label = on ? "Remove from saved" : "Save this listing";
  const heart = <Heart className={`${variant === "card" ? "h-5 w-5" : "h-4 w-4"} ${on ? "fill-maple text-maple" : ""}`} aria-hidden />;
  if (variant === "button") {
    return (
      <button type="button" aria-pressed={on} aria-label={label} className="btn-secondary shrink-0 gap-2 px-3 py-2 text-sm" onClick={() => saved.toggle(listingId)}>
        {heart} {on ? "Saved" : "Save"}
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      className="absolute bottom-2 right-2 flex size-10 items-center justify-center rounded-full bg-paper/95 text-ink shadow hover:text-maple focus-visible:outline-3"
      // The card around it is one big button: none of this is a press on the card.
      onClick={(e) => {
        e.stopPropagation();
        saved.toggle(listingId);
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {heart}
    </button>
  );
}
