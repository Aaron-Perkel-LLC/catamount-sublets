"use server";

import { getDb } from "@/db";
import { requireMessengerOrThrow } from "@/server/viewer";
import type { PosterMessageInput, RelayStatus } from "@/lib/poster-message";
import { relayStatusFor, type RelayResult, sendPosterMessage } from "@/server/services/poster-message";

/** Whether the Message poster form is open for this listing (any signed-in account; the service checks again). */
export async function fetchRelayStatus(listingId: number): Promise<RelayStatus> {
  const user = await requireMessengerOrThrow();
  return relayStatusFor(await getDb(), user, listingId);
}

/** Send one message to a poster through the relay. */
export async function sendPosterMessageAction(input: PosterMessageInput): Promise<RelayResult> {
  const user = await requireMessengerOrThrow();
  return sendPosterMessage(await getDb(), user, input);
}
