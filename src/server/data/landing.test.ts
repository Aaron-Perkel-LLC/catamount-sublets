import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { landingCountKey, landingSearchQuery } from "@/lib/landing-search";
import { landingBoard, landingSearchCounts } from "./landing";
import { publicBoardListings } from "./public-listings";
import { boardListings } from "./listings";
import { setListingVisibility } from "./my-listing";
import { setListingSemesters } from "./semesters";

/**
 * The front page's board: the count is every listing on the board, the
 * covers come newest first from listings shown signed out, each its first
 * photo by order. A listing with no photo is not on the board at all.
 */
let db: Db;
let close: () => Promise<void>;
const admin = { userId: "", isAdmin: true };

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await db.insert(s.semesters).values({ code: "spring27", name: "Spring 2027", active: true });
  const add = async (key: string, photos: { sortOrder: number; thumb: string }[], signedInOnly = false) => {
    const [u] = await db.insert(s.user).values({ email: `${key}@uvm.edu`, name: key }).returning({ id: s.user.id });
    const [l] = await db.insert(s.listings).values({ userId: u.id, address: `${key} St, Burlington`, lat: 44.4778, lon: -73.1965, price: 800 }).returning({ id: s.listings.id });
    await setListingSemesters(db, l.id, [{ code: "spring27", position: 0 }]);
    for (const [i, p] of photos.entries()) {
      await db.insert(s.listingPhotos).values({ listingId: l.id, sortOrder: p.sortOrder, stem: `${key}${i}`.padEnd(32, "0"), displayUrl: `${key}-d${i}`, thumbUrl: p.thumb, cardUrl: "c", sha256: "0".repeat(64) });
    }
    await setListingVisibility(db, l.id, admin, signedInOnly);
  };
  // Inserted in this order, so ids rise: the newest is last.
  await add("a", [{ sortOrder: 0, thumb: "a-first" }]);
  // Its second-inserted photo is first by order.
  await add("b", [
    { sortOrder: 1, thumb: "b-second" },
    { sortOrder: 0, thumb: "b-first" },
  ]);
  await add("hidden", [{ sortOrder: 0, thumb: "hidden-first" }], true);
  await add("nophoto", []);
});
afterAll(() => close());

describe("landingBoard", () => {
  it("counts the board and takes covers newest first from the signed-out board", async () => {
    const board = await landingBoard(db);
    expect(board.count).toBe(3); // a, b and the signed-in-only one; not the one with no photo
    expect(board.thumbs).toEqual(["b-first", "a-first"]);
    expect(board.semesters).toBe("Spring 2027");
  });
});

/**
 * The front page's search counts: each is what Browse shows for the same
 * choice and audience, so a zero here is an empty Browse and nothing else is.
 * Every listing above is $800 a room for Spring 2027.
 */
describe("landingSearchCounts", () => {
  it("counts each semester and cap choice as Browse would, per audience", async () => {
    const pub = await landingSearchCounts(db, "public", ["spring27", "fall27"]);
    const full = await landingSearchCounts(db, "full", ["spring27", "fall27"]);
    expect(pub[landingCountKey("", "")]).toBe(2);
    expect(full[landingCountKey("", "")]).toBe(3);
    expect(pub[landingCountKey("spring27", "900")]).toBe(2);
    expect(full[landingCountKey("spring27", "900")]).toBe(3);
    expect(pub[landingCountKey("", "700")]).toBe(0);
    expect(pub[landingCountKey("fall27", "")]).toBe(0);
    expect(full[landingCountKey("fall27", "1300")]).toBe(0);
    for (const [key, n] of Object.entries(pub)) {
      const [semester, cap] = key.split("|");
      expect((await publicBoardListings(db, landingSearchQuery(semester, cap))).listings.length, key).toBe(n);
    }
    for (const [key, n] of Object.entries(full)) {
      const [semester, cap] = key.split("|");
      expect((await boardListings(db, landingSearchQuery(semester, cap), { viewerId: null })).length, key).toBe(n);
    }
  });
});
