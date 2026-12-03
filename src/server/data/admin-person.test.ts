import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/db/test-db";
import * as s from "@/db/schema";
import { resolveRange } from "@/lib/admin-range";
import { personProfile } from "./admin-person";

type Db = Awaited<ReturnType<typeof createTestDb>>["db"];
let db: Db;
let close: () => Promise<void>;

const all = resolveRange({ range: "all" });

async function person(email: string, extra: Partial<typeof s.user.$inferInsert> = {}): Promise<string> {
  const [u] = await db.insert(s.user).values({ email, name: email.split("@")[0], ...extra }).returning({ id: s.user.id });
  return u.id;
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());
beforeEach(async () => {
  await db.delete(s.emails);
  await db.delete(s.accessRequests);
  await db.delete(s.listingEvents);
  await db.delete(s.listings);
  await db.delete(s.user);
  await db.delete(s.semesters);
  await db.insert(s.semesters).values({ code: "spring27", name: "Spring 2027", sortOrder: 1 });
});

describe("personProfile", () => {
  it("is null for no such account", async () => {
    expect(await personProfile(db, "00000000-0000-4000-8000-000000000000", all)).toBeNull();
  });

  it("gathers the account, their listing and its numbers, alerts, email and requests", async () => {
    const id = await person("tess@uvm.edu", { firstName: "Tess", lastName: "Poster", lastLoginAt: new Date("2026-11-20T15:00:00Z"), noEmail: true, noEmailAt: new Date("2026-11-21T15:00:00Z"), noEmailSource: "unsubscribe" });
    const other = await person("other@uvm.edu");
    await db.insert(s.session).values([
      { userId: id, token: "a", expiresAt: new Date(Date.now() + 86_400_000), updatedAt: new Date("2026-11-25T15:00:00Z") },
      { userId: id, token: "b", expiresAt: new Date(Date.now() - 86_400_000), updatedAt: new Date("2026-11-01T15:00:00Z") },
      { userId: other, token: "c", expiresAt: new Date(Date.now() + 86_400_000), updatedAt: new Date() },
    ]);
    const [l] = await db.insert(s.listings).values({ userId: id, price: 800, address: "52 North Willard Street, Burlington", lat: 44.48, lon: -73.2 }).returning({ id: s.listings.id });
    await db.insert(s.listingSemesters).values({ listingId: l.id, semesterCode: "spring27", position: 0 });
    const [l2] = await db.insert(s.listings).values({ userId: other, price: 600, address: "1 Main Street, Burlington", lat: 44.47, lon: -73.21 }).returning({ id: s.listings.id });
    await db.insert(s.listingEvents).values([
      { listingId: l.id, actorKey: "a".repeat(16), type: "listing_open", createdAt: new Date("2026-11-22T15:00:00Z") },
      { listingId: l.id, actorKey: "b".repeat(16), type: "listing_open", createdAt: new Date("2026-11-22T16:00:00Z") },
      { listingId: l2.id, actorKey: "a".repeat(16), type: "listing_open", createdAt: new Date("2026-11-22T15:00:00Z") },
    ]);
    await db.insert(s.digestSubscriptions).values({ userId: id, enabled: true, enabledAt: new Date("2026-11-10T15:00:00Z") });
    await db.insert(s.savedSearches).values({ userId: id, name: "Cheap rooms", query: "max=700" });
    const [group] = await db.insert(s.emails).values({ status: "sent", subject: "Spring is coming", audience: { kind: "board", tier: "student" }, toLabel: "Board posters", sender: "group" }).returning({ id: s.emails.id });
    const [alone] = await db.insert(s.emails).values({ status: "sent", subject: "Your photos", audience: { kind: "address", email: "tess@uvm.edu" }, toLabel: "tess@uvm.edu", sender: "personal" }).returning({ id: s.emails.id });
    await db.insert(s.emailDeliveries).values([
      { emailId: group.id, userId: id, address: "tess@uvm.edu", status: "left_out", reason: "stop_email", createdAt: new Date("2026-11-23T15:00:00Z") },
      { emailId: alone.id, userId: id, address: "tess@uvm.edu", status: "sent", sentAt: new Date("2026-11-24T15:00:00Z"), createdAt: new Date("2026-11-24T15:00:00Z") },
      { emailId: alone.id, userId: id, address: "admin@uvm.edu", status: "sent", test: true },
      { emailId: group.id, userId: other, address: "other@uvm.edu", status: "sent" },
    ]);
    await db.insert(s.accessRequests).values({ kind: "access", name: "Tess", email: "tess@uvm.edu", message: "Please let me in" });

    const p = await personProfile(db, id, all);
    expect(p).toMatchObject({ id, email: "tess@uvm.edu", firstName: "Tess", lastName: "Poster", role: "user", banned: false, noEmail: true, noEmailSource: "unsubscribe", sessions: 1 });
    expect(p!.lastSeenAt).toEqual(new Date("2026-11-25T15:00:00Z"));
    expect(p!.listing).toMatchObject({ id: l.id, ownerId: id, numbers: { views: 2 } });
    expect(p!.alerts).toMatchObject({ on: true, searches: [{ name: "Cheap rooms", query: "max=700" }], digestsSent: 0 });
    expect(p!.emails.map((e) => [e.subject, e.group, e.status])).toEqual([
      ["Your photos", false, "sent"],
      ["Spring is coming", true, "left_out"],
    ]);
    expect(p!.requests).toHaveLength(1);
  });

  it("has no listing, sessions or alerts for a fresh account", async () => {
    const id = await person("new@uvm.edu");
    const p = await personProfile(db, id, all);
    expect(p).toMatchObject({ listing: null, sessions: 0, lastSeenAt: null, alerts: { on: false, onSince: null, searches: [], digestsSent: 0 }, emails: [], requests: [] });
  });
});
