import { z } from "zod";

/**
 * Environment, validated once. Import getEnv() from server code only.
 *
 * Production (VERCEL_ENV=production) must have every secret; outside production
 * most are optional so `next build`, tests and a fresh clone work without an
 * account anywhere: no RESEND_API_KEY means console-mode mail, no DATABASE_URL
 * means the PGlite dev database (see src/db).
 */

const isProduction = process.env.VERCEL_ENV === "production";

const requiredInProduction = <T extends z.ZodType>(s: T) => (isProduction ? s : s.optional());

const schema = z.object({
  VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  /** Neon, pooled. */
  DATABASE_URL: requiredInProduction(z.url()),
  /** Neon, direct (migrations). */
  DATABASE_URL_UNPOOLED: z.url().optional(),

  /** 32 random bytes, base64 or hex. Signs share tokens and actor keys. */
  APP_SECRET: requiredInProduction(z.string().min(32)),
  /**
   * Signs the links that work without a sign-in (unsubscribes, "still
   * available?"), on its own so APP_SECRET is never read back or rotated. The
   * name is historical. Never required: a deployment without it has no valid
   * links of that kind (src/server/signed-link.ts).
   */
  SURVEY_SECRET: z.string().optional(),
  /** better-auth's own secret for session tokens. */
  BETTER_AUTH_SECRET: requiredInProduction(z.string().min(32)),
  /** The canonical origin, e.g. https://burlingtonsublets.com. */
  APP_URL: z.url().optional(),

  RESEND_API_KEY: requiredInProduction(z.string().min(1)),
  // RESEND_DIGEST_API_KEY, RESEND_MESSAGES_API_KEY and MAILING_ADDRESS: read only in src/server/digest-config.ts.

  /** Private store for raw uploads; public store for processed media. */
  BLOB_UPLOADS_READ_WRITE_TOKEN: requiredInProduction(z.string().min(1)),
  BLOB_MEDIA_READ_WRITE_TOKEN: requiredInProduction(z.string().min(1)),

  /** Bearer token Vercel Cron sends to /api/cron/*. */
  CRON_SECRET: requiredInProduction(z.string().min(16)),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** The validated environment. Throws with every problem listed on first use. */
export function getEnv(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${problems}`);
  }
  cached = parsed.data;
  return cached;
}

export function isProductionEnv(): boolean {
  return isProduction;
}

/**
 * A Vercel deployment that is not Production: a preview (or `vercel dev`).
 * A preview runs on its own copy of the production database (docs/previews.md),
 * so it holds real people's addresses and real photo URLs, and must never act
 * on either: no mail to anyone but the admin, no crons, no provider webhook,
 * no deleting a production file. Every such guard asks this one question.
 * Read at call time, not import time, so tests can stub it.
 */
export function isPreviewDeployment(): boolean {
  return Boolean(process.env.VERCEL) && process.env.VERCEL_ENV !== "production";
}

/** The origin to build absolute URLs on: APP_URL, else Vercel's, else localhost. */
export function appUrl(): string {
  const env = getEnv();
  if (env.APP_URL) return env.APP_URL.replace(/\/$/, "");
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}
