// @vitest-environment jsdom
import { act, createElement, StrictMode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddressCombobox, type AddressState } from "./AddressCombobox";

/**
 * The address field in a browser (jsdom), mounted with React's real client
 * renderer so every effect runs. The stored address may only change when the
 * poster types, picks a suggestion or moves the pin: opening My post must
 * look nothing up and leave the text exactly as stored.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STORED = "Maple Street, Burlington, Chittenden, Vermont, 05401, United States";
const stored: AddressState = { text: STORED, lat: 44.4801, lon: -73.2001, mode: "pinned" };
const MOVED: [number, number] = [44.4762, -73.2106];
const MOVED_AGAIN: [number, number] = [44.4901, -73.1855];

/** The post form's wiring: the field, and a button standing in for the map's onPin. */
function Harness({ initial }: { initial: AddressState }) {
  const [state, setState] = useState(initial);
  return createElement(
    "div",
    null,
    createElement(AddressCombobox, { state, onChange: setState }),
    createElement("button", { id: "move-pin", type: "button", onClick: () => setState((a) => ({ ...a, lat: MOVED[0], lon: MOVED[1], mode: "pinned" })) }),
    createElement("button", { id: "move-pin-again", type: "button", onClick: () => setState((a) => ({ ...a, lat: MOVED_AGAIN[0], lon: MOVED_AGAIN[1], mode: "pinned" })) }),
  );
}

type Reply = { ok: boolean; status: number; json: () => Promise<unknown> };
const reply = (body: unknown, status = 200): Reply => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const fetchMock = vi.fn<(url: string) => Promise<Reply>>();

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const field = () => host.querySelector<HTMLInputElement>('input[name="search_place"]')!;
const hidden = (name: string) => host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!.value;
const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const mount = (initial: AddressState, strict = false) =>
  act(async () => root.render(strict ? createElement(StrictMode, null, createElement(Harness, { initial })) : createElement(Harness, { initial })));
const movePin = (again = false) => act(async () => host.querySelector<HTMLButtonElement>(again ? "#move-pin-again" : "#move-pin")!.click());
/** Type into the controlled input the way a browser does: the native setter, then an input event. */
const type = (text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });

describe("the address field on a stored listing", () => {
  it.each([false, true])("looks nothing up on opening and leaves the address as stored (StrictMode %s)", async (strict) => {
    fetchMock.mockResolvedValue(reply({ short_name: "Maple Street, Burlington" }));
    await mount(stored, strict);
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(field().value).toBe(STORED);
    expect(hidden("lat")).toBe("44.4801");
    expect(hidden("lon")).toBe("-73.2001");
    expect(field().validationMessage).toBe("");
  });

  it("looks the address up when the pin moves, and fills it in", async () => {
    fetchMock.mockResolvedValue(reply({ short_name: "62 King Street, Burlington" }));
    await mount(stored);
    await movePin();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(`/api/geocode?lat=${MOVED[0]}&lon=${MOVED[1]}`);
    expect(field().value).toBe("62 King Street, Burlington");
    expect(hidden("lat")).toBe(String(MOVED[0]));
  });

  it("keeps what the poster typed when a lookup answers late", async () => {
    let answer: (r: Reply) => void = () => {};
    fetchMock.mockReturnValue(new Promise<Reply>((resolve) => (answer = resolve)));
    await mount(stored);
    await movePin();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await type("The yellow house on King");
    await act(async () => answer(reply({ short_name: "62 King Street, Burlington" })));
    await settle();
    expect(field().value).toBe("The yellow house on King");
    expect(hidden("lat")).toBe(String(MOVED[0])); // typing keeps the pin
  });

  it("never lets an earlier pin's answer move a later pin", async () => {
    const answers: ((r: Reply) => void)[] = [];
    fetchMock.mockImplementation(() => new Promise<Reply>((resolve) => answers.push(resolve)));
    await mount(stored);
    await movePin();
    await settle();
    // The second move and the first answer in the same tick, the answer first.
    await act(async () => {
      host.querySelector<HTMLButtonElement>("#move-pin-again")!.click();
      answers[0](reply({ short_name: "62 King Street, Burlington" }));
    });
    await settle();
    expect(hidden("lat")).toBe(String(MOVED_AGAIN[0]));
    expect(hidden("lon")).toBe(String(MOVED_AGAIN[1]));
    expect(field().value).toBe(STORED); // the first answer is for a pin that is gone
    expect(fetchMock).toHaveBeenLastCalledWith(`/api/geocode?lat=${MOVED_AGAIN[0]}&lon=${MOVED_AGAIN[1]}`);
    await act(async () => answers[1](reply({ short_name: "14 North Street, Winooski" })));
    await settle();
    expect(field().value).toBe("14 North Street, Winooski");
    expect(hidden("lat")).toBe(String(MOVED_AGAIN[0]));
  });

  it("fills an emptied field again when the pin moves", async () => {
    fetchMock.mockResolvedValue(reply({ short_name: "62 King Street, Burlington" }));
    await mount(stored);
    await type("Somewhere");
    await type("");
    await movePin();
    await settle();
    expect(field().value).toBe("62 King Street, Burlington");
  });

  it("leaves typed text alone when the pin moves afterwards", async () => {
    await mount(stored);
    await type("The yellow house on King");
    await movePin();
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(field().value).toBe("The yellow house on King");
  });
});

describe("the address field on a new post", () => {
  it("stores a picked suggestion's short name", async () => {
    fetchMock.mockResolvedValue(
      reply([{ display_name: "280 Pearl Street, Burlington, Chittenden, Vermont, 05401, United States", short_name: "280 Pearl Street, Burlington", lat: 44.4801, lon: -73.2101 }]),
    );
    await mount({ text: "", lat: null, lon: null, mode: "none" });
    await type("280 Pearl");
    await settle(420); // the 350 ms debounce
    expect(fetchMock).toHaveBeenCalledWith("/api/geocode?q=280%20Pearl");
    await act(async () => host.querySelector<HTMLLIElement>('li[role="option"]')!.click());
    await settle();
    expect(field().value).toBe("280 Pearl Street, Burlington");
    expect(hidden("lat")).toBe("44.4801");
    expect(field().validationMessage).toBe("");
    expect(fetchMock).toHaveBeenCalledTimes(1); // a pick is not a pin: no reverse lookup
  });
});
