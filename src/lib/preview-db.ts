/**
 * The check the Vercel build makes before it migrates a preview's database
 * (scripts/vercel-build.ts, docs/previews.md). A preview build applies the
 * pending migrations to its own Neon branch; it must never do that to
 * production's. Pure, so the build script and the tests share it.
 */

/** A Neon endpoint's id from a connection string or bare host ("ep-…", without the pooler suffix), or null. */
export function neonEndpoint(urlOrHost: string | undefined): string | null {
  const raw = urlOrHost?.trim();
  if (!raw) return null;
  let host = raw;
  if (raw.includes("://")) {
    try {
      host = new URL(raw).hostname;
    } catch {
      return null;
    }
  }
  const label = host.toLowerCase().split(".")[0]?.replace(/-pooler$/, "");
  return label || null;
}

export interface PreviewDbEnv {
  /** The branch the build would migrate (the direct connection). */
  DATABASE_URL_UNPOOLED?: string;
  /** The branch the deployment will serve from. */
  DATABASE_URL?: string;
  /** Production's Neon host, set by hand for Preview so a preview can recognise it. */
  PRODUCTION_DATABASE_HOST?: string;
}

/** Why a preview build must not migrate, or null when it may. Never includes a connection string. */
export function previewDatabaseProblem(env: PreviewDbEnv): string | null {
  const target = neonEndpoint(env.DATABASE_URL_UNPOOLED);
  const served = neonEndpoint(env.DATABASE_URL);
  const production = neonEndpoint(env.PRODUCTION_DATABASE_HOST);
  if (!target || !served) return "DATABASE_URL and DATABASE_URL_UNPOOLED are not both set for this preview: the Neon integration did not give it a branch (docs/previews.md).";
  if (!production) return "PRODUCTION_DATABASE_HOST is not set for Preview, so this build cannot tell its database from production's (docs/previews.md).";
  if (target === production || served === production) return "This preview's database is production's. A preview must run on its own Neon branch (docs/previews.md).";
  if (target !== served) return "DATABASE_URL and DATABASE_URL_UNPOOLED point at different Neon branches (docs/previews.md).";
  return null;
}
