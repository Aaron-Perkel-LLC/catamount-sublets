/**
 * Vercel's build command (vercel.json → `npm run build:vercel`).
 *
 * Production: `next build`, nothing else. Production's migrations are applied
 * by hand, behind a restore branch, on the admin's say (CLAUDE.md rule 1).
 *
 * Preview: each preview has its own Neon branch, a copy of production made by
 * Neon's Vercel integration (docs/previews.md). The build applies the pending
 * migrations to that branch, after checking it is not production's
 * (src/lib/preview-db.ts), then builds. A failed check or migration fails the
 * build, so a preview never comes up on a database it shouldn't have, or on a
 * schema older than its code.
 */
import { spawnSync } from "node:child_process";
import { previewDatabaseProblem } from "../src/lib/preview-db";

function run(command: string, args: string[]): void {
  const r = spawnSync(command, args, { stdio: "inherit", env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

if (process.env.VERCEL_ENV === "preview") {
  const problem = previewDatabaseProblem({
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_URL_UNPOOLED: process.env.DATABASE_URL_UNPOOLED,
    PRODUCTION_DATABASE_HOST: process.env.PRODUCTION_DATABASE_HOST,
  });
  if (problem) {
    console.error(`[build] Not migrating, not building: ${problem}`);
    process.exit(1);
  }
  console.log("[build] Preview: applying pending migrations to this preview's own database branch.");
  run("npx", ["drizzle-kit", "migrate"]);
}

run("npx", ["next", "build"]);
