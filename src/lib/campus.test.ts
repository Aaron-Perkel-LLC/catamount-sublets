import { describe, expect, it } from "vitest";
import { campusForSchool, campusPoint, DEFAULT_CAMPUS, resolveCampus } from "./campus";

describe("resolveCampus", () => {
  it("takes the URL, then the remembered pick, then the school, then the default", () => {
    expect(resolveCampus("champlain", "uvm", "uvm")).toBe("champlain");
    expect(resolveCampus(undefined, "champlain", "uvm")).toBe("champlain");
    expect(resolveCampus(undefined, "uvm", "champlain")).toBe("uvm");
    expect(resolveCampus(undefined, undefined, "champlain")).toBe("champlain");
    expect(resolveCampus(undefined, undefined, "uvm")).toBe("uvm");
    expect(resolveCampus(undefined, undefined, null)).toBe(DEFAULT_CAMPUS);
  });

  it("ignores a cookie that names no campus", () => {
    expect(resolveCampus(undefined, "mars", "champlain")).toBe("champlain");
    expect(resolveCampus(undefined, "", null)).toBe(DEFAULT_CAMPUS);
  });
});

it("maps each school to its own campus, and anything else to the default", () => {
  expect(campusForSchool("uvm")).toBe("uvm");
  expect(campusForSchool("champlain")).toBe("champlain");
  expect(campusForSchool(null)).toBe(DEFAULT_CAMPUS);
  expect(DEFAULT_CAMPUS).toBe("uvm");
  expect(campusPoint("champlain").name).toBe("Champlain");
});
