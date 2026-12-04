import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DualRange, SingleRange } from "./RangeSlider";

/**
 * The sliders take their values from the URL, which can say anything (the
 * front page's search sends a floor of 0; a link can be edited by hand). The
 * fill must stay on the track whatever comes in.
 */
const noop = () => {};
const money = (n: number) => `$${n}`;
const dual = (low: number, high: number) =>
  renderToStaticMarkup(createElement(DualRange, { label: "Rent", min: 450, max: 1500, step: 50, low, high, format: money, anyLabel: "Any price", onChange: noop, onCommit: noop }));
const single = (value: number) =>
  renderToStaticMarkup(createElement(SingleRange, { label: "Distance", min: 0.25, max: 3, step: 0.25, value, format: (n: number) => `${n} mi`, anyLabel: "Any distance", onChange: noop, onCommit: noop }));

/** The fill's left and right edges, as percentages of the track. */
function fill(html: string): { left: number; right: number } {
  const m = /left:(-?[\d.]+)%;right:(-?[\d.]+)%/.exec(html);
  if (!m) throw new Error("no fill");
  return { left: Number(m[1]), right: Number(m[2]) };
}
const values = (html: string) => [...html.matchAll(/value="([^"]+)"/g)].map((m) => Number(m[1]));

describe("DualRange", () => {
  it("draws an in-range pair as it is", () => {
    const html = dual(600, 900);
    expect(html).toContain("$600 – $900");
    expect(fill(html).left).toBeCloseTo((150 / 1050) * 100);
    expect(values(html)).toEqual([600, 900]);
  });

  it("keeps a floor below the range on the track (the front page sends 0)", () => {
    const html = dual(0, 900);
    expect(fill(html).left).toBe(0);
    expect(html).toContain("Up to $900");
    expect(values(html)).toEqual([450, 900]);
  });

  it.each([
    [0, 5000],
    [-100, 900],
    [2000, 9000],
    [0, 100],
    [900, 100000],
  ])("never draws outside the track for %i to %i", (low, high) => {
    const { left, right } = fill(dual(low, high));
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeGreaterThanOrEqual(0);
    expect(left + right).toBeLessThanOrEqual(100);
  });

  it("names an open end", () => {
    expect(dual(0, 5000)).toContain("Any price");
    expect(dual(900, 5000)).toContain("$900 and up");
  });
});

describe("SingleRange", () => {
  it.each([
    [50, 100],
    [0, 0],
    [1.625, 50],
  ])("holds %f on the track", (value, width) => {
    const m = /width:(-?[\d.]+)%/.exec(single(value));
    expect(Number(m?.[1])).toBeCloseTo(width);
  });
  it("reads past the end as any", () => expect(single(50)).toContain("Any distance"));
});
