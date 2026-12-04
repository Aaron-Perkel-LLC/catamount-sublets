"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import type { ListingStatus } from "@/lib/options";
import { peopleQuery } from "@/lib/people-search";
import { requireAdmin } from "@/server/auth";
import { approveAccessRequest, dismissAccessRequest, revokeApprovedEmail } from "@/server/data/access-requests";
import { listingForViewer, type ListingDto } from "@/server/data/listings";
import { setSetting, type Announcement } from "@/server/data/settings";
import { noticeInput, type NoticeInput } from "@/lib/notices";
import { createNotice, deleteNotice, duplicateNotice, setNoticeActive, updateNotice } from "@/server/data/notices";
import * as admin from "@/server/services/admin";
import { type AskPreview, askPreview, sendAsks, sendAskTest } from "@/server/services/listing-outcome";
import { photoOpFor, type PhotoOp, type PhotosResult } from "@/server/services/listing";
import { type DigestOverview, type DigestRender, digestOverview, renderDigestFor, sendDigestTest, setDigestSwitch } from "@/server/services/digest";

const revalidate = () => {
  for (const p of ["/admin", "/browse", "/map", "/post", "/"]) revalidatePath(p);
};

export async function adminAddSemester(input: { code: string; name: string }): Promise<admin.Result> {
  await requireAdmin();
  const r = await admin.addSemester(await getDb(), input);
  if (r.ok) revalidate();
  return r;
}

export async function adminToggleSemester(code: string): Promise<admin.Result<{ active: boolean }>> {
  await requireAdmin();
  const r = await admin.toggleSemester(await getDb(), z.string().max(40).parse(code));
  if (r.ok) revalidate();
  return r;
}

export async function adminDeleteSemester(code: string): Promise<admin.Result> {
  await requireAdmin();
  const r = await admin.deleteSemester(await getDb(), z.string().max(40).parse(code));
  if (r.ok) revalidate();
  return r;
}

export async function adminArchivePreview(code: string): Promise<admin.ArchivePlan> {
  await requireAdmin();
  return admin.archivePlan(await getDb(), z.string().max(40).parse(code));
}

export async function adminArchiveCommit(code: string, confirm: string): Promise<admin.Result<{ listings: number; filesDeleted: number }>> {
  await requireAdmin();
  const r = await admin.archiveCommit(await getDb(), z.string().max(40).parse(code), z.string().max(40).parse(confirm));
  if (r.ok) revalidate();
  return r;
}

/** The "still available?" email for a semester's posters: who it would go to, then the send. */
export async function adminOutcomeAskPreview(code: string): Promise<AskPreview> {
  await requireAdmin();
  return askPreview(await getDb(), z.string().max(40).parse(code));
}

export async function adminSendOutcomeAsks(code: string, confirm: string): Promise<admin.Result<{ sent: number; failed: number; skipped: number }>> {
  await requireAdmin();
  const r = await sendAsks(await getDb(), z.string().max(40).parse(code), z.string().max(40).parse(confirm), { pauseMs: 600 });
  if (r.ok) revalidatePath("/admin");
  return r;
}

/** The "still available?" email for one listing, with its real links, to the signed-in admin only. Records no ask. */
export async function adminSendOutcomeAskTest(code: string, listingId: number): Promise<admin.Result<{ to: string }>> {
  const me = await requireAdmin();
  return sendAskTest(await getDb(), { id: me.id, email: me.email }, code, listingId);
}

const announcementInput = z.object({ active: z.boolean(), message: z.string().trim().max(2000), style: z.enum(["info", "warning", "success"]) });

export async function adminSetAnnouncement(input: Announcement): Promise<admin.Result> {
  const user = await requireAdmin();
  const parsed = announcementInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the announcement." };
  if (parsed.data.active && !parsed.data.message) return { ok: false, error: "Write the message first." };
  await setSetting(await getDb(), "announcement", parsed.data, user.id);
  revalidate();
  return { ok: true, data: undefined };
}

export async function adminSetReadOnly(active: boolean, message: string): Promise<admin.Result> {
  const user = await requireAdmin();
  await setSetting(await getDb(), "read_only", { active: Boolean(active), message: z.string().trim().max(300).parse(message) }, user.id);
  revalidate();
  return { ok: true, data: undefined };
}

export async function adminSetListingStatus(listingId: number, status: ListingStatus): Promise<admin.Result> {
  await requireAdmin();
  const r = await admin.adminSetStatus(await getDb(), z.number().int().positive().parse(listingId), status);
  if (r.ok) revalidate();
  return r;
}

/** Show any listing to signed-out visitors or keep it to signed-in students, whenever it was posted. */
export async function adminSetListingVisibility(listingId: number, signedInOnly: boolean): Promise<admin.Result> {
  await requireAdmin();
  const r = await admin.adminSetVisibility(await getDb(), z.number().int().positive().parse(listingId), z.boolean().parse(signedInOnly));
  if (r.ok) revalidate();
  return r;
}

/** A listing's rooms, bedrooms, roommates and price basis, under the post form's rules; never its price. */
export async function adminSetListingRooms(input: unknown): Promise<admin.Result<{ priceText: string }>> {
  await requireAdmin();
  const r = await admin.adminSetRooms(await getDb(), input);
  if (r.ok) revalidate();
  return r;
}

/** Any listing, whatever its status or semesters, for the admin's listing view. */
export async function adminLoadListing(listingId: number): Promise<ListingDto | null> {
  const me = await requireAdmin();
  return listingForViewer(await getDb(), z.number().int().positive().parse(listingId), me.id, { anyVisibility: true });
}

export async function adminDeleteListing(listingId: number): Promise<admin.Result> {
  await requireAdmin();
  const r = await admin.adminDeleteListing(await getDb(), z.number().int().positive().parse(listingId));
  if (r.ok) revalidate();
  return r;
}

export async function adminSetBanned(userId: string, banned: boolean, reason: string | null): Promise<admin.Result> {
  const me = await requireAdmin();
  const r = await admin.setBanned(await getDb(), z.string().uuid().parse(userId), banned, reason, me.id);
  if (r.ok) revalidate();
  return r;
}

/** Student or community, by hand (admin.setTier). */
export async function adminSetTier(userId: string, tier: "student" | "community"): Promise<admin.Result> {
  await requireAdmin();
  const r = await admin.setTier(await getDb(), z.string().uuid().parse(userId), tier);
  if (r.ok) revalidate();
  return r;
}

export async function adminSetNoEmail(userId: string, noEmail: boolean): Promise<admin.Result> {
  await requireAdmin();
  const r = await admin.setNoEmail(await getDb(), z.string().uuid().parse(userId), z.boolean().parse(noEmail));
  if (r.ok) revalidate();
  return r;
}

/** Move an account to a new address (admin.changeEmail); `dryRun` previews it. */
export async function adminChangeEmail(userId: string, email: string, dryRun: boolean): Promise<admin.Result<admin.EmailChange>> {
  await requireAdmin();
  const r = await admin.changeEmail(await getDb(), z.string().uuid().parse(userId), email, z.boolean().parse(dryRun));
  if (r.ok && !dryRun) revalidate();
  return r;
}

/** Forget that an address bounces (admin.clearBounce). */
export async function adminClearBounce(address: string): Promise<admin.Result<{ cleared: boolean }>> {
  await requireAdmin();
  const r = await admin.clearBounce(await getDb(), address);
  if (r.ok) revalidate();
  return r;
}

export async function adminDeletePerson(userId: string, dryRun: boolean): Promise<admin.Result<admin.DeletionReport>> {
  const me = await requireAdmin();
  const r = await admin.deletePerson(await getDb(), z.string().uuid().parse(userId), me.id, dryRun);
  if (r.ok && !dryRun) revalidate();
  return r;
}

/** The quick-jump box (src/components/admin/QuickJump.tsx): listings by number or address, people by the People search. */
export async function adminQuickFind(q: string): Promise<admin.QuickFind> {
  await requireAdmin();
  const parsed = peopleQuery.safeParse(q);
  if (!parsed.success) return { listings: [], people: [] };
  return admin.quickFind(await getDb(), parsed.data);
}

/** The People tab's search: ids of every account matching `q` (all of them for ""). The query is never logged. */
export async function adminSearchPeople(q: string): Promise<admin.Result<{ ids: string[] }>> {
  await requireAdmin();
  const parsed = peopleQuery.safeParse(q);
  if (!parsed.success) return { ok: false, error: "That search is too long." };
  return { ok: true, data: { ids: await admin.searchPeopleIds(await getDb(), parsed.data) } };
}

export async function adminLoadInventory(): Promise<admin.InventoryListing[]> {
  await requireAdmin();
  return admin.imageInventory(await getDb());
}

export async function adminPhotoOp(photoId: number, op: PhotoOp): Promise<PhotosResult> {
  const me = await requireAdmin();
  const r = await photoOpFor(await getDb(), me, z.number().int().positive().parse(photoId), op);
  if (r.ok) revalidate();
  return r;
}

export async function adminBulkDeletePhotos(photoIds: number[]): Promise<admin.Result<{ deleted: number; kept: number }>> {
  await requireAdmin();
  const r = await admin.bulkDeletePhotos(await getDb(), z.array(z.number().int().positive()).max(500).parse(photoIds));
  if (r.ok) revalidate();
  return r;
}

export async function adminLoadOrphans(): Promise<admin.OrphanReport> {
  await requireAdmin();
  return admin.orphanReport(await getDb(), true);
}

export async function adminDeleteOrphans(urls: string[], confirm: number): Promise<admin.Result<{ deleted: number }>> {
  await requireAdmin();
  return admin.deleteOrphans(await getDb(), z.array(z.string().max(500)).max(2000).parse(urls), z.number().int().nonnegative().parse(confirm));
}

const requestId = z.number().int().positive();

/** Approve an access request: its address may sign in from now on. */
export async function adminApproveAccessRequest(id: number): Promise<admin.Result<{ email: string }>> {
  const me = await requireAdmin();
  const email = await approveAccessRequest(await getDb(), requestId.parse(id), me.id);
  if (!email) return { ok: false, error: "That request was already handled." };
  revalidatePath("/admin");
  return { ok: true, data: { email } };
}

/** Close an access request without approving it. */
export async function adminDismissAccessRequest(id: number): Promise<admin.Result> {
  await requireAdmin();
  if (!(await dismissAccessRequest(await getDb(), requestId.parse(id)))) return { ok: false, error: "That request was already handled." };
  revalidatePath("/admin");
  return { ok: true, data: undefined };
}

/** Take an approval back: the address is a community account again (see revokeApprovedEmail for one with a listing). */
export async function adminRevokeApprovedEmail(email: string): Promise<admin.Result<{ keptStudent: boolean }>> {
  const me = await requireAdmin();
  const r = await revokeApprovedEmail(await getDb(), z.string().email().max(254).parse(email), me.id);
  if (!r) return { ok: false, error: "That address wasn't on the list." };
  revalidatePath("/admin");
  return { ok: true, data: { keptStudent: r === "kept_student" } };
}

/* ------------------------------------------------------- weekly digest */

/** Who would get the digest now, as counts (no addresses), and the switch's state. */
export async function adminDigestOverview(): Promise<DigestOverview> {
  await requireAdmin();
  return digestOverview(await getDb());
}

/** One person's digest, rendered in full; its unsubscribe links are the admin's own. */
export async function adminDigestRender(userId: string): Promise<DigestRender | null> {
  const me = await requireAdmin();
  return renderDigestFor(await getDb(), z.string().uuid().parse(userId), me.id);
}

/** Send one person's digest to the admin's own address only. Records nothing; works with the switch off. */
export async function adminDigestSendTest(userId: string): Promise<admin.Result<{ to: string; total: number; fallback: boolean }>> {
  const me = await requireAdmin();
  return sendDigestTest(await getDb(), { id: me.id, email: me.email }, userId);
}

/** The master switch; turning it on is refused while anything blocks the digest. */
export async function adminSetDigestSwitch(enabled: boolean): Promise<admin.Result> {
  const me = await requireAdmin();
  const r = await setDigestSwitch(await getDb(), z.boolean().parse(enabled), me.id);
  return r.ok ? { ok: true, data: undefined } : r;
}

// ---- Popup notices (Announce → Popup) ----------------------------------------

const noticeId = z.number().int().positive();
const badNotice = { ok: false as const, error: "That notice is gone." };

/** Creates (no id) or edits a notice. Editing a live one does not show it again to people who dismissed it. */
export async function adminSaveNotice(id: number | null, input: NoticeInput): Promise<admin.Result<{ id: number }>> {
  const me = await requireAdmin();
  const parsed = noticeInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the notice." };
  const db = await getDb();
  if (id === null) return { ok: true, data: { id: await createNotice(db, parsed.data, me.id) } };
  const target = noticeId.safeParse(id);
  if (!target.success || !(await updateNotice(db, target.data, parsed.data, me.id))) return badNotice;
  return { ok: true, data: { id: target.data } };
}

/** Activating one deactivates whichever was active. */
export async function adminSetNoticeActive(id: number, active: boolean): Promise<admin.Result> {
  const me = await requireAdmin();
  const input = z.object({ id: noticeId, active: z.boolean() }).safeParse({ id, active });
  if (!input.success) return badNotice;
  const r = await setNoticeActive(await getDb(), input.data.id, input.data.active, me.id);
  if (r === "conflict") return { ok: false, error: "Another popup was activated at the same moment. Reload and try again." };
  if (r === "missing") return { ok: false, error: input.data.active ? "That notice is gone or past its last day; duplicate it to show it again." : "That notice is gone." };
  return { ok: true, data: undefined };
}

/** "Show again": a copy with a new id, inactive. */
export async function adminDuplicateNotice(id: number): Promise<admin.Result<{ id: number }>> {
  const me = await requireAdmin();
  const target = noticeId.safeParse(id);
  const copy = target.success ? await duplicateNotice(await getDb(), target.data, me.id) : null;
  return copy === null ? badNotice : { ok: true, data: { id: copy } };
}

export async function adminDeleteNotice(id: number): Promise<admin.Result> {
  await requireAdmin();
  const target = noticeId.safeParse(id);
  const ok = target.success && (await deleteNotice(await getDb(), target.data));
  return ok ? { ok: true, data: undefined } : badNotice;
}
