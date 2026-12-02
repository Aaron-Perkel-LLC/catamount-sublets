// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The alerts popover in a browser (jsdom): it opens from its button. A tap or
 * click outside lands on a full-screen backdrop that only closes it (so the
 * listing under the finger isn't opened by the same tap); a tap inside it
 * doesn't close it; Escape does.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@/server/actions/digest", () => ({ saveSearchAction: vi.fn(async () => ({ ok: true, data: { digestOn: true } })) }));

let root: Root;
let host: HTMLElement;
let outside: HTMLElement;

beforeEach(async () => {
  host = document.createElement("div");
  outside = document.createElement("p");
  document.body.append(host, outside);
  root = createRoot(host);
  const { SaveSearchButton } = await import("./SaveSearchButton");
  await act(async () => {
    root.render(createElement(SaveSearchButton, { query: "semester=spring27", suggestedName: "Spring 2027", digestOn: false, savedCount: 0, alreadySaved: false }));
  });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  outside.remove();
});

const button = () => host.querySelector<HTMLButtonElement>('button[aria-label="Get alerts for this search"]')!;
const panel = () => host.querySelector('[role="group"]');
const open = async () => {
  await act(async () => button().click());
  expect(panel()).not.toBeNull();
};
const backdrop = () => host.querySelector<HTMLElement>("[data-backdrop]");
const tap = async (target: HTMLElement) => {
  await act(async () => target.click());
};

describe("the alerts popover", () => {
  it("covers the page while open, and a tap outside (on the cover) only closes it", async () => {
    expect(backdrop()).toBeNull();
    await open();
    const cover = backdrop()!;
    expect(cover.className).toContain("fixed");
    expect(cover.className).toContain("inset-0");
    const underneath = vi.fn();
    outside.addEventListener("click", underneath);
    await tap(cover);
    expect(panel()).toBeNull();
    expect(backdrop()).toBeNull();
    expect(underneath).not.toHaveBeenCalled();
  });

  it("stays open for a tap inside it", async () => {
    await open();
    await tap(host.querySelector("input")!);
    expect(panel()).not.toBeNull();
  });

  it("closes on Escape and gives focus back to its button", async () => {
    await open();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button());
  });
});
