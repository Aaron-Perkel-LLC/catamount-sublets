import { describe, expect, it } from "vitest";
import { boardSearchParams, boardView, canonicalFilterQuery, defaultSearchName, describeFilters, filterCount, filterSearchParams, parseListingQuery, parseSavedQuery, withQuery } from "./listing-filters";

it("parses a shared URL leniently", () => {
  const q = parseListingQuery({
    min_price: "500",
    max_price: "1200",
    semester: "spring27",
    max_distance: "1.5",
    amenities: ["pets", "bogus", "ac", "ac"],
    negotiable: "1",
    open_to: "women",
    sort: "closest",
    id: "187",
    via: "share",
  });
  expect(q).toEqual({
    minPrice: 500,
    maxPrice: 1200,
    semester: "spring27",
    maxDistance: 1.5,
    amenities: ["pets", "ac"],
    negotiable: true,
    openTo: "women",
    minRooms: undefined,
    noRoommates: false,
    sort: "closest",
    id: 187,
    via: "share",
  });
  expect(filterCount(q)).toBe(7);
  expect(filterSearchParams(q).toString()).toBe(
    "min_price=500&max_price=1200&semester=spring27&max_distance=1.5&amenities=pets&amenities=ac&negotiable=1&open_to=women",
  );
});

it("drops a lone price bound, bad values and empties", () => {
  const q = parseListingQuery({ min_price: "500", sort: "sideways", open_to: "cats", max_distance: "-2", semester: "" });
  expect(q.minPrice).toBeUndefined();
  expect(q.sort).toBe("newest");
  expect(q.openTo).toBeUndefined();
  expect(q.maxDistance).toBeUndefined();
  expect(q.semester).toBeUndefined();
  expect(filterCount(q)).toBe(0);
  expect(withQuery("/map", filterSearchParams(q))).toBe("/map");
});

it("swaps an inverted price range", () => {
  const q = parseListingQuery({ min_price: "1200", max_price: "500" });
  expect([q.minPrice, q.maxPrice]).toEqual([500, 1200]);
});

describe("saved searches use Browse's query string", () => {
  it("canonicalises: filters only, amenities sorted, unusable values dropped", () => {
    expect(canonicalFilterQuery("sort=closest&id=9&via=share&amenities=pets&amenities=ac&semester=spring27&bogus=1")).toBe("semester=spring27&amenities=ac&amenities=pets");
    expect(canonicalFilterQuery("max_price=900&min_price=1200")).toBe("min_price=900&max_price=1200");
    expect(canonicalFilterQuery("max_price=900")).toBe("");
    expect(canonicalFilterQuery("")).toBe("");
  });

  it("reads a stored search back exactly as Browse reads its URL", () => {
    const stored = canonicalFilterQuery("semester=spring27&max_distance=1.5&negotiable=1&open_to=women&amenities=laundry");
    // With the campus made explicit: a stored search without `from=` measures from the default.
    expect(parseSavedQuery(stored)).toEqual(parseListingQuery({ semester: "spring27", max_distance: "1.5", negotiable: "1", open_to: "women", amenities: ["laundry"], from: "uvm" }));
    expect(parseSavedQuery("amenities=ac&amenities=pets").amenities).toEqual(["ac", "pets"]);
  });

  it("carries the campus in the URL, and stores the default as no campus at all", () => {
    expect(parseListingQuery({ from: "champlain" }).campus).toBe("champlain");
    expect(parseListingQuery({ from: "mars" }).campus).toBeUndefined();
    expect(parseListingQuery({}).campus).toBeUndefined();
    expect(filterSearchParams(parseListingQuery({ max_distance: "1", from: "champlain" })).toString()).toBe("max_distance=1&from=champlain");
    // Every search saved before the picker has no `from=`, so it keeps its exact stored string.
    expect(canonicalFilterQuery("max_distance=1&from=uvm")).toBe("max_distance=1");
    expect(canonicalFilterQuery("max_distance=1")).toBe("max_distance=1");
    expect(canonicalFilterQuery("from=champlain&max_distance=1")).toBe("max_distance=1&from=champlain");
    expect(parseSavedQuery("max_distance=1").campus).toBe("uvm");
    expect(parseSavedQuery("max_distance=1&from=champlain").campus).toBe("champlain");
    expect(describeFilters(parseSavedQuery("max_distance=1&from=champlain"))).toBe("Within 1 mi of Champlain");
  });

  it("describes the filters in words, cut to fit a name", () => {
    const q = parseListingQuery({ semester: "spring27", min_price: "0", max_price: "900", max_distance: "1", amenities: ["furnished", "pets"] });
    expect(describeFilters(q, "Spring 2027")).toBe("Spring 2027 · Up to $900 · Within 1 mi of UVM · Furnished, Pets OK");
    expect(describeFilters(parseListingQuery({}))).toBe("Every new listing");
    const long = parseListingQuery({ semester: "spring27", min_price: "500", max_price: "900", max_distance: "1.5", amenities: ["furnished", "parking", "laundry", "dishwasher", "ac", "pets"], negotiable: "1", open_to: "nonbinary" });
    const name = defaultSearchName(long, "Spring 2027", 60);
    expect(name.length).toBeLessThanOrEqual(60);
    expect(name.endsWith("…")).toBe(true);
  });
});

describe("rooms and roommates filters", () => {
  it("reads 2+, 3+ and 4+ rooms and No roommates, and drops anything else", () => {
    const q = parseListingQuery({ rooms: "3", no_roommates: "1" });
    expect([q.minRooms, q.noRoommates]).toEqual([3, true]);
    expect(filterCount(q)).toBe(2);
    expect(filterSearchParams(q).toString()).toBe("rooms=3&no_roommates=1");
    for (const bad of ["1", "5", "2.5", "two", ""]) expect(parseListingQuery({ rooms: bad }).minRooms).toBeUndefined();
    expect(parseListingQuery({ no_roommates: "yes" }).noRoommates).toBe(false);
  });

  it("goes after every older filter, so it never reorders them", () => {
    expect(canonicalFilterQuery("no_roommates=1&rooms=2&open_to=men&min_price=0&max_price=900")).toBe("min_price=0&max_price=900&open_to=men&rooms=2&no_roommates=1");
  });

  it("leaves every saved search stored before it byte for byte the same", () => {
    // The shapes saved searches were stored in before rooms existed: each re-canonicalises to itself.
    for (const stored of [
      "",
      "min_price=0&max_price=900",
      "min_price=500&max_price=1200&semester=spring27&max_distance=1.5&amenities=ac&amenities=pets&negotiable=1&open_to=women",
      "semester=fall27&amenities=furnished",
      "max_distance=2&open_to=nonbinary",
      "negotiable=1",
    ]) {
      expect(canonicalFilterQuery(stored)).toBe(stored);
      expect(parseSavedQuery(stored)).toMatchObject({ minRooms: undefined, noRoommates: false });
    }
  });

  it("says them in words", () => {
    expect(describeFilters(parseListingQuery({ min_price: "0", max_price: "900", rooms: "3", no_roommates: "1" }))).toBe("Up to $900 · 3+ rooms · No roommates");
  });
});

describe("Browse's view (list or map)", () => {
  it("is the map only for view=map", () => {
    expect(boardView({ view: "map" })).toBe("map");
    for (const v of [undefined, "", "list", "MAP", "satellite"]) expect(boardView({ view: v })).toBe("list");
    expect(boardView({ view: ["map", "list"] })).toBe("map");
  });

  it("rides in the URL beside the filters and the sort, and switching it changes nothing else", () => {
    const q = parseListingQuery({ min_price: "0", max_price: "900", semester: "spring27", amenities: ["pets"], rooms: "2", sort: "closest", view: "map" });
    const list = boardSearchParams(q, "list").toString();
    const map = boardSearchParams(q, "map").toString();
    expect(map).toBe(`${list}&view=map`);
    expect(list).toContain("min_price=0&max_price=900");
    expect(list).toContain("sort=closest");
    // The same filters come back out of either URL.
    const back = parseListingQuery(Object.fromEntries(new URLSearchParams(map)));
    expect(filterSearchParams(back).toString()).toBe(filterSearchParams(q).toString());
    expect(boardSearchParams(parseListingQuery({}), "list").toString()).toBe("");
    expect(boardSearchParams(parseListingQuery({}), "map").toString()).toBe("view=map");
  });

  it("is never part of a saved search", () => {
    expect(canonicalFilterQuery("semester=spring27&view=map&sort=closest")).toBe("semester=spring27");
  });
});
