import { z } from "zod";

/** The heart's one input: which listing, and whether it should be saved. Shared by the Server Action and the button. */
export const setSavedInput = z.object({
  listingId: z.number().int().positive(),
  saved: z.boolean(),
});
export type SetSavedInput = z.infer<typeof setSavedInput>;

/** After signing in from the heart's prompt: Browse opens the listing and saves it. */
export function signInToSave(id: number): string {
  return `/sign-in?next=${encodeURIComponent(`/browse?id=${id}&save=1`)}`;
}
