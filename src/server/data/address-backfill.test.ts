import { afterAll, beforeAll, describe, expect, it } from "vitest";

const { createTestDb } = await import("@/db/test-db");
const s = await import("@/db/schema");
const { asc } = await import("drizzle-orm");
const { shortenAddresses } = await import("./address-backfill");

type Db = Awaited<ReturnType<typeof createTestDb>>["db"];
let db: Db;
let close: () => Promise<void>;

// id order: the stored address, and what the backfill should leave in its place (null: untouched).
const ROWS: [string, string | null][] = [
  ["Maple Street, Burlington, Chittenden, Vermont, 05401, United States", "Maple Street, Burlington"],
  ["280, Pearl Street, Burlington, Chittenden County, Vermont, 05401, United States", "280 Pearl Street, Burlington"],
  ["280 Pearl Street, Burlington, Chittenden, Vermont, 05401, United States", "280 Pearl Street, Burlington"],
  ["62, King Street, Burlington", "62 King Street, Burlington"],
  ["62 King Street, Downtown, Burlington", null],
  ["The yellow house on King", null],
  ["1 Main St, Plattsburgh, Clinton, New York, 12901, United States", null],
];

const everything = () => db.select().from(s.listings).orderBy(asc(s.listings.id));

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  for (const [i, [address]] of ROWS.entries()) {
    const [u] = await db.insert(s.user).values({ email: `p${i}@uvm.edu`, name: `p${i}` }).returning({ id: s.user.id });
    await db.insert(s.listings).values({
      userId: u.id,
      price: 700 + i,
      address,
      lat: 44.47 + i / 1000,
      lon: -73.21 - i / 1000,
      areaLat: 44.4705 + i / 1000,
      areaLon: -73.2105 - i / 1000,
      updatedAt: new Date(Date.UTC(2026, 8, 1 + i, 12)),
    });
  }
});
afterAll(() => close());

describe("shortening the stored addresses", () => {
  it("a dry run lists every change and writes nothing", async () => {
    const before = await everything();
    const dry = await shortenAddresses(db, { apply: false });
    expect(dry.applied).toBe(false);
    expect(dry.changes).toEqual(
      before.flatMap((row, i) => (ROWS[i][1] !== null && ROWS[i][0] !== ROWS[i][1] ? [{ id: row.id, before: ROWS[i][0], after: ROWS[i][1] }] : [])),
    );
    expect(dry.changes).toHaveLength(4);
    expect(dry.skipped).toEqual([{ id: before[6].id, address: ROWS[6][0], state: "NY" }]);
    expect(await everything()).toEqual(before);
  });

  it("applying rewrites the address and nothing else, and a second run finds nothing", async () => {
    const before = await everything();
    const applied = await shortenAddresses(db, { apply: true });
    expect(applied.applied).toBe(true);
    expect(applied.changes).toHaveLength(4);
    const after = await everything();
    expect(after.map((r) => r.address)).toEqual(ROWS.map(([stored, short]) => short ?? stored));
    // lat/lon, the area, updated_at and every other column are as they were.
    expect(after.map((r) => ({ ...r, address: "" }))).toEqual(before.map((r) => ({ ...r, address: "" })));

    const again = await shortenAddresses(db, { apply: true });
    expect(again.changes).toEqual([]);
    expect(again.skipped).toHaveLength(1);
    expect(await everything()).toEqual(after);
  });
});
