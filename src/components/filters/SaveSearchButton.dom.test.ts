// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The alerts popover in a browser (jsdom): it opens from its button, and a
 * tap or click outside it, or Escape, closes it; a tap inside it doesn't.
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
const press = async (target: EventTarget) => {
  await act(async () => {
    target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  });
};

describe("the alerts popover", () => {
  it("closes on a tap or click outside it", async () => {
    await open();
    await press(outside);
    expect(panel()).toBeNull();
  });

  it("stays open for a tap inside it", async () => {
    await open();
    await press(host.querySelector("input")!);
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
