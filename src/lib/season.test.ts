import { describe, expect, it } from "vitest";
import { HOLIDAY } from "@/config/site";
import { holidaySeason } from "./season";

describe("holidaySeason", () => {
  it("runs 1 December 2026 through New Year's Day 2027", () => {
    expect(HOLIDAY).toEqual({ from: "2026-12-01", through: "2027-01-01" });
  });

  it("starts and ends at Eastern midnight, not UTC midnight", () => {
    // Eastern is five hours behind UTC in December.
    expect(holidaySeason(new Date("2026-12-01T04:59:59Z"))).toBe(false); // 30 Nov 23:59:59 ET
    expect(holidaySeason(new Date("2026-12-01T05:00:00Z"))).toBe(true); // 1 Dec 00:00 ET
    expect(holidaySeason(new Date("2027-01-02T04:59:59Z"))).toBe(true); // 1 Jan 23:59:59 ET
    expect(holidaySeason(new Date("2027-01-02T05:00:00Z"))).toBe(false); // 2 Jan 00:00 ET
  });

  it("is on through December and off on either side of the season", () => {
    expect(holidaySeason(new Date("2026-12-14T17:00:00Z"))).toBe(true);
    expect(holidaySeason(new Date("2026-12-28T17:00:00Z"))).toBe(true);
    expect(holidaySeason(new Date("2026-11-15T17:00:00Z"))).toBe(false);
    expect(holidaySeason(new Date("2027-01-02T17:00:00Z"))).toBe(false);
  });

  it("does not come back the next December", () => {
    expect(holidaySeason(new Date("2027-12-10T17:00:00Z"))).toBe(false);
  });
});
