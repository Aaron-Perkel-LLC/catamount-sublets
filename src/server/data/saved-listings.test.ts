import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { LIMITS } from "@/config/site";
import { setListingVisibility } from "./my-listing";
import { leaks, SECRET } from "./public-leak-fixture";
import { removeUnavailableSaved, savedBoard, savedListingIds, saveListing, unsaveListing } from "./saved-listings";
import { setListingSemesters } from "./semesters";

/** Saved listings against a real (PGlite) database: what each level may save and is shown. */
let db: Db;
let close: () => Promise<void>;
let publicId: number;
let studentsOnlyId: number;
let secondPublicId: number;
let student: { level: "student"; userId: string };
let community: { level: "community"; userId: string };
let other: { level: "community"; userId: string };
const admin = { userId: "", isAdmin: true };

const mkUser = async (email: string, tier: "student" | "community" = "student") =>
  (await db.insert(s.user).values({ email, name: email.split("@")[0], tier }).returning({ id: s.user.id }))[0].id;

async function addListing(email: string, v: Partial<typeof s.listings.$inferInsert> & { price: number }, isPublic: boolean) {
  const userId = await mkUser(email);
  const [l] = await db
    .insert(s.listings)
    .values({ userId, address: `${v.price} Plain St, Burlington`, lat: 44.48, lon: -73.2, ...v })
    .returning({ id: s.listings.id });
  await setListingSemesters(db, l.id, [{ code: "spring27", position: 0 }]);
  await db.insert(s.listingPhotos).values({
    listingId: l.id,
    sortOrder: 0,
    stem: `p${l.id}`.padEnd(32, "0"),
    displayUrl: `/photos/${l.id}-display.webp`,
    thumbUrl: `/photos/${l.id}-thumb.webp`,
    cardUrl: `/photos/${l.id}-card.jpg`,
    sha256: "0".repeat(64),
  });
  await setListingVisibility(db, l.id, admin, !isPublic);
  return l.id;
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await db.insert(s.semesters).values({ code: "spring27", name: "Spring 2027", active: true });
  publicId = await addListing(
    SECRET.email,
    { price: 875, address: SECRET.address, lat: SECRET.lat, lon: SECRET.lon, description: SECRET.description, contactEmail: SECRET.contactEmail, contactPhone: SECRET.phone },
    true,
  );
  studentsOnlyId = await addListing("quiet@uvm.edu", { price: 700 }, false);
  secondPublicId = await addListing("second@uvm.edu", { price: 650 }, true);
  student = { level: "student", userId: await mkUser("seeker@uvm.edu") };
  community = { level: "community", userId: await mkUser("seeker@example.com", "community") };
  other = { level: "community", userId: await mkUser("other@example.com", "community") };
});
afterAll(() => close());

describe("saving", () => {
  it("saves once, lists newest save first, and unsaves", async () => {
    expect(await saveListing(db, student, publicId)).toBe("saved");
    expect(await saveListing(db, student, publicId)).toBe("saved");
    await new Promise((r) => setTimeout(r, 5));
    expect(await saveListing(db, student, studentsOnlyId)).toBe("saved");
    expect(await savedListingIds(db, student.userId)).toEqual([studentsOnlyId, publicId]);
    await unsaveListing(db, student.userId, publicId);
    await unsaveListing(db, student.userId, publicId); // again: nothing to do, no error
    expect(await savedListingIds(db, student.userId)).toEqual([studentsOnlyId]);
    await saveListing(db, student, publicId);
  });

  it("is the person's own list: someone else's is untouched", async () => {
    expect(await saveListing(db, other, publicId)).toBe("saved");
    await unsaveListing(db, community.userId, publicId);
    expect(await savedListingIds(db, other.userId)).toEqual([publicId]);
    expect(await savedListingIds(db, community.userId)).toEqual([]);
  });

  it("refuses what is not on the person's board, the same way for each reason", async () => {
    expect(await saveListing(db, community, studentsOnlyId)).toBe("not_found"); // kept to students
    expect(await saveListing(db, community, 999_999)).toBe("not_found"); // no such listing
    expect(await saveListing(db, student, 999_999)).toBe("not_found");
    expect(await savedListingIds(db, community.userId)).toEqual([]);
  });

  it("stops at the cap", async () => {
    const capped = { level: "student" as const, userId: await mkUser("hoarder@uvm.edu") };
    const ids: number[] = [];
    for (let i = 0; i < LIMITS.savedListingsMax; i++) ids.push((await db.insert(s.listings).values({ userId: await mkUser(`p${i}@uvm.edu`), address: `${i} Cap St`, lat: 44.48, lon: -73.2, price: 500 }).returning({ id: s.listings.id }))[0].id);
    await db.insert(s.savedListings).values(ids.map((listingId) => ({ userId: capped.userId, listingId })));
    expect(await saveListing(db, capped, publicId)).toBe("limit");
    await unsaveListing(db, capped.userId, ids[0]);
    expect(await saveListing(db, capped, publicId)).toBe("saved");
  });
});

describe("the Saved page", () => {
  it("gives a student the full listings, newest save first", async () => {
    const board = await savedBoard(db, student, "uvm");
    expect(board.listings.map((l) => l.id)).toEqual([publicId, studentsOnlyId]);
    expect(board.unavailable).toBe(0);
    expect(board.listings.every((l) => l.audience === undefined && "address" in l)).toBe(true);
  });

  it("gives a community account the public projection only", async () => {
    expect(await saveListing(db, community, publicId)).toBe("saved");
    const board = await savedBoard(db, community, "uvm");
    expect(board.listings.map((l) => l.id)).toEqual([publicId]);
    expect(board.listings[0].audience).toBe("public");
    expect(leaks(JSON.stringify(board))).toEqual([]);
  });

  it("drops a listing that turns students-only from a community account's page, as a count", async () => {
    await saveListing(db, community, secondPublicId);
    await setListingVisibility(db, secondPublicId, admin, true);
    const board = await savedBoard(db, community, "uvm");
    expect(board.listings.map((l) => l.id)).toEqual([publicId]);
    expect(board.unavailable).toBe(1);
    expect(JSON.stringify(board)).not.toContain("650");
    // A student who saved it still has it.
    await saveListing(db, student, secondPublicId);
    expect((await savedBoard(db, student, "uvm")).listings.map((l) => l.id)).toContain(secondPublicId);
  });

  it("counts a taken-down listing as unavailable, brings it back when it is up again, and removes it on request", async () => {
    await db.update(s.listings).set({ status: "taken" }).where(eq(s.listings.id, studentsOnlyId));
    let board = await savedBoard(db, student, "uvm");
    expect(board.listings.map((l) => l.id)).not.toContain(studentsOnlyId);
    expect(board.unavailable).toBe(1);

    await db.update(s.listings).set({ status: "open" }).where(eq(s.listings.id, studentsOnlyId));
    board = await savedBoard(db, student, "uvm");
    expect(board.listings.map((l) => l.id)).toContain(studentsOnlyId);
    expect(board.unavailable).toBe(0);

    await db.update(s.listings).set({ status: "taken" }).where(eq(s.listings.id, studentsOnlyId));
    expect(await removeUnavailableSaved(db, student)).toBe(1);
    expect(await savedListingIds(db, student.userId)).not.toContain(studentsOnlyId);
    // Only theirs, and only the unavailable ones.
    expect(await savedListingIds(db, student.userId)).toContain(publicId);
    expect(await removeUnavailableSaved(db, community)).toBe(1); // the one that turned students-only
    expect(await savedListingIds(db, community.userId)).toEqual([publicId]);
    expect(await savedListingIds(db, other.userId)).toEqual([publicId]);
  });

  it("forgets a save when the listing or the account is deleted", async () => {
    await db.delete(s.listings).where(eq(s.listings.id, secondPublicId));
    expect(await savedListingIds(db, student.userId)).not.toContain(secondPublicId);
    await db.delete(s.user).where(eq(s.user.id, other.userId));
    expect(await db.select().from(s.savedListings).where(eq(s.savedListings.userId, other.userId))).toHaveLength(0);
  });
});
