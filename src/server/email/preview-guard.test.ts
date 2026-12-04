import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_INBOX } from "@/config/site";

/**
 * A preview deployment runs on a copy of the production database, so every
 * address it knows is a real person's. sendMail() is the one way mail leaves,
 * and on a preview it reaches the admin and nobody else (docs/previews.md).
 */
const sends: { to: string; subject: string }[] = [];
vi.mock("resend", () => ({
  Resend: class {
    emails = {
      send: async (m: { to: string; subject: string }) => {
        sends.push({ to: m.to, subject: m.subject });
        return { data: { id: "re_1" }, error: null };
      },
    };
  },
}));

const { PREVIEW_HELD_ID, previewRoute, sendMail } = await import("./send");
type Kind = Parameters<typeof previewRoute>[0];

const STUDENT = "abc1234@uvm.edu";
const ALL_KINDS: Kind[] = ["login_code", "admin_notice", "access_request", "welcome", "email_direct", "email_group", "outcome_ask", "digest", "poster_message"];
const mail = (kind: Kind, to: string) => sendMail({ to, subject: "Hello", react: createElement("p", null, "Hi"), kind, apiKey: "re_sub" });

function deployment(vercelEnv: "preview" | "development" | "production" | undefined) {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", vercelEnv);
  vi.stubEnv("RESEND_API_KEY", "re_root");
}

beforeEach(() => {
  sends.length = 0;
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("previewRoute", () => {
  it("sends to the admin as written, whatever the kind", () => {
    for (const kind of ALL_KINDS) expect(previewRoute(kind, ADMIN_INBOX!.toUpperCase()), kind).toEqual({ action: "send" });
  });
  it("never routes anything to anyone else", () => {
    for (const kind of ALL_KINDS) {
      const r = previewRoute(kind, STUDENT);
      expect(r.action === "hold" || (r.action === "redirect" && r.to === ADMIN_INBOX), kind).toBe(true);
    }
  });
  it("holds the kinds that go to many people", () => {
    for (const kind of ["email_group", "digest", "outcome_ask", "welcome"] as const) expect(previewRoute(kind, STUDENT)).toEqual({ action: "hold" });
  });
});

describe("sendMail on a preview deployment", () => {
  it.each(["preview", "development", undefined] as const)("reaches only the admin (VERCEL_ENV=%s)", async (env) => {
    deployment(env);
    for (const kind of ALL_KINDS) await mail(kind, STUDENT);
    expect(sends.length).toBeGreaterThan(0);
    for (const s of sends) expect(s.to).toBe(ADMIN_INBOX);
  });

  it("sends a code for anyone to the admin, saying who it was for", async () => {
    deployment("preview");
    expect(await mail("login_code", STUDENT)).toMatchObject({ ok: true, id: "re_1" });
    expect(sends).toEqual([{ to: ADMIN_INBOX, subject: `[Preview, for ${STUDENT}] Hello` }]);
  });

  it("sends the admin's own mail untouched", async () => {
    deployment("preview");
    await mail("login_code", ADMIN_INBOX!);
    expect(sends).toEqual([{ to: ADMIN_INBOX, subject: "Hello" }]);
  });

  it("holds bulk mail: reported sent, nothing leaves", async () => {
    deployment("preview");
    expect(await mail("email_group", STUDENT)).toEqual({ ok: true, id: PREVIEW_HELD_ID });
    expect(await mail("digest", STUDENT)).toEqual({ ok: true, id: PREVIEW_HELD_ID });
    expect(sends).toEqual([]);
  });
});

describe("sendMail in production", () => {
  it("sends to the person, as written", async () => {
    deployment("production");
    await mail("login_code", STUDENT);
    await mail("email_group", STUDENT);
    expect(sends).toEqual([
      { to: STUDENT, subject: "Hello" },
      { to: STUDENT, subject: "Hello" },
    ]);
  });
});
