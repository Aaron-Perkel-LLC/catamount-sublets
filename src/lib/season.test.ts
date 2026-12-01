import { describe, expect, it } from "vitest";
import { HOLIDAY } from "@/config/site";
import { holidaySeason } from "./season";

describe("holidaySeason", () => {
  it("runs 1–25 December 2026", () => {
    expect(HOLIDAY).toEqual({ from: "2026-12-01", through: "2026-12-25" });
  });

  it("starts and ends at Eastern midnight, not UTC midnight", () => {
    // Eastern is five hours behind UTC in December.
    expect(holidaySeason(new Date("2026-12-01T04:59:59Z"))).toBe(false); // 30 Nov 23:59:59 ET
    expect(holidaySeason(new Date("2026-12-01T05:00:00Z"))).toBe(true); // 1 Dec 00:00 ET
    expect(holidaySeason(new Date("2026-12-26T04:59:59Z"))).toBe(true); // 25 Dec 23:59:59 ET
    expect(holidaySeason(new Date("2026-12-26T05:00:00Z"))).toBe(false); // 26 Dec 00:00 ET
  });

  it("is on through the month and off on either side of it", () => {
    expect(holidaySeason(new Date("2026-12-14T17:00:00Z"))).toBe(true);
    expect(holidaySeason(new Date("2026-11-15T17:00:00Z"))).toBe(false);
    expect(holidaySeason(new Date("2027-01-02T17:00:00Z"))).toBe(false);
  });

  it("does not come back the next December", () => {
    expect(holidaySeason(new Date("2027-12-10T17:00:00Z"))).toBe(false);
  });
});
