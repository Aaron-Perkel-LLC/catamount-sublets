"use client";

import { Bell, BellRing } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { DIGEST } from "@/config/site";
import { digestWhen } from "@/lib/digest";
import { saveSearchAction } from "@/server/actions/digest";

export interface SaveSearchProps {
  /** Browse's filters as a query string (filterSearchParams); the server makes it canonical. */
  query: string;
  /** The filters in words, offered as the name. */
  suggestedName: string;
  digestOn: boolean;
  savedCount: number;
  /** These filters are already one of the person's saved searches. */
  alreadySaved: boolean;
}

/**
 * "Get alerts for this search". Opens a small panel to name the search; when
 * the weekly email is off, the save button says it turns the email on
 * ("Save and email me weekly"), and that press is the opt-in. Saving never
 * turns mail on silently.
 */
export function SaveSearchButton({ query, suggestedName, digestOn, savedCount, alreadySaved }: SaveSearchProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(suggestedName);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ digestOn: boolean } | null>(null);
  const [pending, start] = useTransition();
  const panelId = useId();
  const nameId = useId();
  const opener = useRef<HTMLButtonElement>(null);

  // Escape closes it, focus back on the button. (A tap or click outside lands on the backdrop below.)
  // Not while a save is in flight, so its answer has somewhere to show.
  useEffect(() => {
    if (!open || pending) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      opener.current?.focus();
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open, pending]);

  // A new filter set (the page re-renders with new props) starts over.
  const [forQuery, setForQuery] = useState(query);
  if (forQuery !== query) {
    setForQuery(query);
    setName(suggestedName);
    setSaved(null);
    setError(null);
    setOpen(false);
  }

  if (alreadySaved || saved) {
    const on = saved ? saved.digestOn : digestOn;
    return (
      <span role="status" className="flex items-center gap-1.5 text-sm text-ink-2">
        <BellRing aria-hidden className="size-4 text-lake" />
        {/* A phone has the count beside this, so only the word and the link to manage it. */}
        <Link href="/account#alerts" className="link md:hidden">
          {saved ? "Saved" : "Saved search"}
        </Link>
        <span className="hidden md:inline">
          {saved ? "Saved." : "Saved search."}{" "}
          <Link href="/account#alerts" className="link">
            {on ? `New matches come ${digestWhen()}s` : "Turn on the weekly email"}
          </Link>
        </span>
      </span>
    );
  }

  const full = savedCount >= DIGEST.maxSavedSearches;
  return (
    <div className="relative">
      {/* Tinted, not a plain outline, so it reads as an action of its own and not part of the sort beside it. */}
      <button
        ref={opener}
        type="button"
        className="inline-flex items-center gap-1.5 rounded-full border border-notice-line bg-notice-tint px-3 py-1.5 text-sm font-bold text-notice-ink hover:border-lake"
        aria-label="Get alerts for this search"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        <Bell aria-hidden className="size-4" />
        <span className="md:hidden">Alerts</span>
        <span className="hidden md:inline">Get alerts for this search</span>
      </button>
      {/*
       * An invisible layer over the page while it is open, as the filter sheet and the menu have: a tap or click
       * outside lands here and only closes it, so the listing (or link) under the finger needs a tap of its own.
       */}
      {open && <div aria-hidden data-backdrop className="fixed inset-0 z-20" onClick={() => !pending && setOpen(false)} />}
      {open && (
        <div id={panelId} role="group" aria-label="Get alerts for this search" className="absolute right-0 z-30 mt-2 flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-3 rounded-2xl border border-line bg-paper p-4 shadow-lg">
          {full ? (
            <p className="text-sm text-ink-2">
              You have {DIGEST.maxSavedSearches} saved searches, the most there can be.{" "}
              <Link href="/account#alerts" className="link">
                Delete one on Account
              </Link>{" "}
              to save this one.
            </p>
          ) : (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                start(async () => {
                  setError(null);
                  const r = await saveSearchAction({ query, name, enableDigest: !digestOn });
                  if (r.ok) setSaved({ digestOn: r.data.digestOn });
                  else setError(r.error);
                });
              }}
            >
              <label htmlFor={nameId} className="flex flex-col gap-1 text-sm font-bold">
                Name
                <input id={nameId} className="field font-normal" value={name} maxLength={DIGEST.savedSearchNameMaxChars} onChange={(e) => setName(e.target.value)} required />
              </label>
              <p className="text-sm text-ink-2">
                {digestOn
                  ? `It joins your weekly email: new listings matching any of your searches, ${digestWhen()}s.`
                  : `One email a week, ${digestWhen()}s, with new listings that match, and none when nothing new does. Unsubscribe from any email or from Account.`}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="btn-primary py-1.5 text-sm" disabled={pending}>
                  {pending ? "Saving…" : digestOn ? "Save search" : "Save and email me weekly"}
                </button>
                <button type="button" className="btn-secondary py-1.5 text-sm" onClick={() => setOpen(false)}>
                  Cancel
                </button>
              </div>
              <p role="status" aria-live="polite" className="text-sm text-error-ink empty:hidden">
                {error}
              </p>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
