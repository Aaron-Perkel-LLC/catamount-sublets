import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as digest } from "./digest/route";
import { GET as email } from "./email/route";
import { GET as sweep } from "./sweep/route";
import { POST as webhook } from "../email/webhook/route";

/** A preview runs on a copy of production: its crons and the provider's webhook never act there, and never open the database. */
vi.mock("@/db", () => ({
  getDb: async () => {
    throw new Error("a preview's cron or webhook reached the database");
  },
}));

const SECRET = "a-test-cron-secret-0123456789";
const call = (path: string) => new Request(`http://localhost/api/cron/${path}`, { headers: { authorization: `Bearer ${SECRET}` } });

afterEach(() => vi.unstubAllEnvs());

describe("on a preview deployment", () => {
  it.each([
    ["sweep", sweep],
    ["digest", digest],
    ["email", email],
  ] as const)("the %s cron does nothing, even with the secret", async (name, GET) => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("CRON_SECRET", SECRET);
    const res = await GET(call(name));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ acted: false, reason: "not_production" });
    expect((await GET(new Request(`http://localhost/api/cron/${name}`))).status).toBe(401);
  });

  it("the mail provider's webhook is not there, even with a secret set", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("RESEND_WEBHOOK_SECRET", "whsec_dGVzdA==");
    const res = await webhook(new Request("http://localhost/api/email/webhook", { method: "POST", body: "{}" }));
    expect(res.status).toBe(404);
  });
});
