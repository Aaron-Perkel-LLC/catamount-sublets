import { afterEach, describe, expect, it, vi } from "vitest";
import { deletableMedia, mediaPathname } from "./index";

/**
 * A preview shares the public store with production and its photo rows are
 * copies of production's, so it may delete only what a preview wrote.
 */
const PROD = "https://abc123.public.blob.vercel-storage.com/listings/7/x-display.webp";
const MINE = "https://abc123.public.blob.vercel-storage.com/preview/listings/7/y-display.webp";

afterEach(() => vi.unstubAllEnvs());

describe("media on a preview deployment", () => {
  it("writes under preview/ and deletes only from there", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(mediaPathname("listings/7/y-display.webp")).toBe("preview/listings/7/y-display.webp");
    expect(deletableMedia([PROD, MINE, "", "/seed/a.jpg", "not a url", "https://abc123.public.blob.vercel-storage.com/listings/preview/z.webp"])).toEqual([MINE]);
  });
});

describe("media in production and off Vercel", () => {
  it("is unchanged", () => {
    for (const env of ["production", undefined] as const) {
      vi.stubEnv("VERCEL", env ? "1" : undefined);
      vi.stubEnv("VERCEL_ENV", env);
      expect(mediaPathname("listings/7/y.webp")).toBe("listings/7/y.webp");
      expect(deletableMedia([PROD, MINE, "", "/seed/a.jpg"])).toEqual([PROD, MINE]);
    }
  });
});
