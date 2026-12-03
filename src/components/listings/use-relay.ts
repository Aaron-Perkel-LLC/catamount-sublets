"use client";

import { useEffect, useState, useTransition } from "react";
import type { EventSource } from "@/lib/options";
import { containsLink, LINK_REFUSAL, POSTER_MESSAGE_LIMITS, type RelayStatus } from "@/lib/poster-message";
import { fetchRelayStatus, sendPosterMessageAction } from "@/server/actions/poster-message";

/**
 * The message relay from the browser, for both of its forms (a community
 * account's Message poster box and a student's Message panel): whether this
 * listing takes a message (asked when the form mounts, so the listing itself
 * never carries it), and one send per opened form under its own idempotency
 * key, so a double tap is one email.
 */
export function useRelay(listingId: number, source: EventSource | null, enabled = true) {
  const [status, setStatus] = useState<RelayStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    fetchRelayStatus(listingId)
      .then((s) => live && setStatus(s))
      .catch(() => live && setStatus("unavailable"));
    return () => {
      live = false;
    };
  }, [listingId, enabled]);

  const send = (body: string) => {
    setError(null);
    if (containsLink(body)) return setError(LINK_REFUSAL);
    start(async () => {
      const r = await sendPosterMessageAction({ listingId, body, idempotencyKey: key, source }).catch(() => ({ ok: false as const, error: "Your message didn't go through. Try again." }));
      if (r.ok) setSent(true);
      else {
        setError(r.error);
        // A failed send keeps its key on the server; a fresh key lets the next press try again.
        if (!r.error.includes("still sending")) setKey(crypto.randomUUID());
      }
    });
  };

  return { status, error, sent, pending, send };
}

/** Whether the Send button may be pressed for this text. */
export function sendable(body: string): boolean {
  const n = body.trim().length;
  return n >= POSTER_MESSAGE_LIMITS.minChars && n <= POSTER_MESSAGE_LIMITS.maxChars;
}
