"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { LIMITS } from "@/config/site";
import { setSavedInput } from "@/lib/saved-listings";
import { ForbiddenError } from "@/server/auth";
import { removeUnavailableSaved, saveListing, unsaveListing } from "@/server/data/saved-listings";
import { getViewer, refOf } from "@/server/viewer";

/**
 * The heart, for any signed-in account. Every call acts on the session's own
 * rows; what may be saved is the viewer level's board (the data layer checks).
 *
 * setSavedAction revalidates nothing, on purpose: a revalidation makes the
 * router re-fetch the page the heart is on, at the address it was loaded
 * with, which puts `?id=N&save=1` back in the address bar after Browse took
 * it out (a reload would then save the listing again). The pages that show
 * saves read the session on every request, so there is nothing cached to clear.
 */
export type SavedResult = { ok: true; saved: boolean } | { ok: false; error: string };

async function signedInRef() {
  const ref = refOf(await getViewer());
  if (!ref.userId) throw new ForbiddenError();
  return ref;
}

export async function setSavedAction(input: unknown): Promise<SavedResult> {
  const ref = await signedInRef();
  const parsed = setSavedInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That listing couldn't be saved." };
  const db = await getDb();
  if (!parsed.data.saved) {
    await unsaveListing(db, ref.userId, parsed.data.listingId);
    return { ok: true, saved: false };
  }
  const r = await saveListing(db, ref, parsed.data.listingId);
  if (r === "not_found") return { ok: false, error: "That listing isn't up any more, so it can't be saved." };
  if (r === "limit") return { ok: false, error: `You can save up to ${LIMITS.savedListingsMax} listings. Remove one from Saved first.` };
  return { ok: true, saved: true };
}

/** "Remove them" on the Saved page: drops the saves that are no longer on the person's board. */
export async function removeUnavailableSavedAction(): Promise<{ removed: number }> {
  const ref = await signedInRef();
  const removed = await removeUnavailableSaved(await getDb(), ref);
  revalidatePath("/saved");
  return { removed };
}
