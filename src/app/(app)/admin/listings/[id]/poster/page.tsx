import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db";
import { requireAdminPage } from "@/server/auth";
import { listingOwnerAndStatus } from "@/server/data/my-listing";

/**
 * A listing's "Posted by", for the admin: on to that person's page. The
 * listing view's DTO never carries the poster's id, so the link goes by the
 * listing's number and the server looks the person up.
 */
export default async function AdminListingPoster({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  await requireAdminPage(`/admin/listings/${raw}/poster`);
  const id = Number(raw);
  if (!/^\d{1,9}$/.test(raw) || id <= 0) notFound();
  const owner = await listingOwnerAndStatus(await getDb(), id);
  if (!owner) notFound();
  redirect(`/admin/people/${owner.userId}`);
}
