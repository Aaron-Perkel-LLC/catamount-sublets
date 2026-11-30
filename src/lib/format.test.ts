import { describe, expect, it } from "vitest";
import { addressState, comparable, formatAddress, formatBytes, formatMoney, listingMapLinks, shortAddressFromDetails } from "./format";

describe("formatAddress", () => {
  it("drops the administrative tail and joins a bare house number", () => {
    expect(formatAddress("62, King Street, Downtown, Burlington, Chittenden County, Vermont, 05401, United States")).toBe(
      "62 King Street, Downtown, Burlington",
    );
    expect(formatAddress("118 Colchester Avenue, Burlington, VT, 05401, USA")).toBe("118 Colchester Avenue, Burlington");
    expect(formatAddress("County Road, Winooski, Vermont")).toBe("County Road, Winooski");
    expect(formatAddress("  ")).toBe("");
    expect(formatAddress("Vermont")).toBe("Vermont");
  });
});

describe("formatAddress as the stored short form", () => {
  const cases: [string, string][] = [
    // A house number joined to its street, as Photon writes it.
    ["280 Pearl Street, Burlington, Chittenden, Vermont, 05401, United States", "280 Pearl Street, Burlington"],
    // Street only.
    ["Maple Street, Burlington, Chittenden, Vermont, 05401, United States", "Maple Street, Burlington"],
    // A number with its own comma, as Nominatim writes it.
    ["280, Pearl Street, Burlington, Chittenden County, Vermont, 05401, United States", "280 Pearl Street, Burlington"],
    ["280, Pearl Street, Burlington", "280 Pearl Street, Burlington"],
    ["12B, North Street, Old North End, Burlington, Chittenden, Vermont, 05401, United States", "12B North Street, Old North End, Burlington"],
    // A county that is also a town: only the county goes, and only when a town is left.
    ["Main Street, Franklin, Franklin, Vermont, United States", "Main Street, Franklin"],
    ["12 Main Street, Essex, Vermont", "12 Main Street, Essex"],
    ["12 Main Street, Five Corners, Essex, Chittenden County, Vermont", "12 Main Street, Five Corners, Essex"],
    // …so a county name that could be the town stays; an extra county does no harm, a lost town would.
    ["8 State Street, Montpelier, Washington, Vermont, 05602, United States", "8 State Street, Montpelier, Washington"],
    ["12 Main Street, Five Corners, Essex, Vermont, 05452, United States", "12 Main Street, Five Corners, Essex"],
    ["5 Park Street, Morrisville, Lamoille, Vermont, 05661, United States", "5 Park Street, Morrisville"],
    // Towns named like states stay.
    ["12 Ethan Allen Highway, Georgia, Vermont, 05468, United States", "12 Ethan Allen Highway, Georgia"],
    ["3 Main Street, Washington, Orange, Vermont, United States", "3 Main Street, Washington, Orange"],
    // Without a state after it, a county name is somebody's town.
    ["4 Depot Street, Colchester, Chittenden", "4 Depot Street, Colchester, Chittenden"],
    ["1 Main St, Plattsburgh, Clinton, New York, 12901, United States", "1 Main St, Plattsburgh, Clinton"],
    // The state and ZIP in one segment; a trailing comma; a number that is not a house number.
    ["4417 Quillfeather Lane, Burlington, Vermont 05401", "4417 Quillfeather Lane, Burlington"],
    ["1 Main St, Plattsburgh, NY 12901, USA", "1 Main St, Plattsburgh"],
    ["62 King St, Burlington,", "62 King St, Burlington"],
    ["3, 62 King St, Burlington", "3, 62 King St, Burlington"],
    ["1, 2, or 3 rooms on Buell", "1, 2, or 3 rooms on Buell"],
  ];
  it.each(cases)("%s → %s", (long, short) => {
    expect(formatAddress(long)).toBe(short);
  });
  it("leaves a short address exactly as it is", () => {
    for (const [, short] of cases) expect(formatAddress(short)).toBe(short);
    for (const typed of ["62 King St, Burlington", "The yellow house on King", "Redstone Lofts, building 3"]) expect(formatAddress(typed)).toBe(typed);
  });
  it("never empties an address", () => {
    expect(formatAddress(", VT")).toBe("VT");
    expect(formatAddress(" , ")).toBe(",");
  });
});

describe("addressState", () => {
  it("names the state in the tail, or none", () => {
    expect(addressState("Maple Street, Burlington, Chittenden, Vermont, 05401, United States")).toBe("VT");
    expect(addressState("118 Colchester Avenue, Burlington, VT, 05401, USA")).toBe("VT");
    expect(addressState("1 Main St, Plattsburgh, Clinton, New York, 12901, United States")).toBe("NY");
    expect(addressState("1 Main St, Plattsburgh, NY 12901, USA")).toBe("NY");
    expect(addressState("12 Ethan Allen Highway, Georgia, Vermont")).toBe("VT");
    expect(addressState("12 Ethan Allen Highway, Georgia")).toBeNull();
    expect(addressState("Maple Street, Burlington")).toBeNull();
    expect(addressState(null)).toBeNull();
  });
});

describe("comparable", () => {
  it("ignores case and whitespace, nothing else", () => {
    expect(comparable("  Sunny  room.\n\nNear CAMPUS ")).toBe(comparable("sunny room. near campus"));
    expect(comparable("Sunny room")).not.toBe(comparable("Sunny rooms"));
    expect(comparable("802-555-0100")).not.toBe(comparable("802 555 0100"));
  });
});

describe("shortAddressFromDetails", () => {
  it("assembles from fields, falling back to the display name", () => {
    expect(
      shortAddressFromDetails("x", { house_number: "62", road: "King Street", neighbourhood: "Downtown", city: "Burlington" }),
    ).toBe("62 King Street, Downtown, Burlington");
    expect(shortAddressFromDetails("x", { road: "Main Street", town: "Winooski", suburb: "Winooski" })).toBe(
      "Main Street, Winooski",
    );
    expect(shortAddressFromDetails("University of Vermont, Burlington, Vermont, United States", {})).toBe(
      "University of Vermont, Burlington",
    );
  });
});

describe("listingMapLinks", () => {
  it("points at the pin, with the short address as Apple's label", () => {
    const links = listingMapLinks("62 King Street, Burlington, Vermont, United States", 44.4762, -73.2106);
    expect(links.google).toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("44.4762,-73.2106")}`);
    expect(links.apple).toBe(`https://maps.apple.com/?ll=44.4762,-73.2106&q=${encodeURIComponent("62 King Street, Burlington")}`);
  });
  it("sends a Plattsburgh pin to Plattsburgh though its stored address names no state", () => {
    const links = listingMapLinks("1 Main St, Plattsburgh", 44.6995, -73.4529);
    expect(new URL(links.google).searchParams.get("query")).toBe("44.6995,-73.4529");
    expect(new URL(links.apple).searchParams.get("ll")).toBe("44.6995,-73.4529");
    expect(new URL(links.apple).searchParams.get("q")).toBe("1 Main St, Plattsburgh");
    expect(links.google + links.apple).not.toMatch(/VT|Vermont/);
  });
});

it("formatMoney and formatBytes", () => {
  expect(formatMoney(1200)).toBe("$1,200");
  expect(formatMoney(850.5)).toBe("$851");
  expect(formatBytes(820 * 1024)).toBe("820 KB");
  expect(formatBytes(12.4 * 1024 * 1024)).toBe("12 MB");
  expect(formatBytes(1.2 * 1024 ** 3)).toBe("1.2 GB");
});
