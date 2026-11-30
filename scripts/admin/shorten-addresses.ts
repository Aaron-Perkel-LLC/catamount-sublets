/**
 * One-off: rewrite every stored long-form address ("Maple Street, Burlington,
 * Chittenden, Vermont, 05401, United States") to the short form the post form
 * stores ("Maple Street, Burlington"). House numbers stay; lat/lon, the
 * approximate area and updated_at are not touched; an address naming a state
 * other than Vermont is listed and left alone (src/server/data/address-backfill.ts).
 * Running it again finds nothing.
 *
 *   npm run shorten-addresses                # dry run (the default; --dry-run says so explicitly)
 *   npm run shorten-addresses -- --apply
 *
 * Unlike the other scripts here it prints addresses, before and after for
 * every row, so the change can be checked line by line before it is applied:
 * run it in a terminal and keep the output out of logs and tickets. Against
 * production --apply is a production write: only on Aaron's go-ahead, behind
 * a restore branch, with production's DATABASE_URL exported.
 */
import { getDb } from "../../src/db";
import { shortenAddresses } from "../../src/server/data/address-backfill";

function databaseName(): string {
  const url = process.env.DATABASE_URL;
  if (!url) return "local PGlite (.pglite); DATABASE_URL is not set";
  try {
    return new URL(url).host;
  } catch {
    return "DATABASE_URL (unparseable)";
  }
}

async function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((a) => a !== "--apply" && a !== "--dry-run");
  if (unknown.length) throw new Error(`unknown argument(s): ${unknown.join(" ")} (use --dry-run or --apply)`);
  if (args.includes("--apply") && args.includes("--dry-run")) throw new Error("--apply and --dry-run together; pick one.");
  const apply = args.includes("--apply");
  console.log(`database: ${databaseName()}`);

  const result = await shortenAddresses(await getDb(), { apply });
  for (const c of result.changes) console.log(`#${c.id}\n  before: ${JSON.stringify(c.before)}\n  after:  ${JSON.stringify(c.after)}`);
  for (const k of result.skipped) console.log(`#${k.id}\n  skipped (${k.state}): ${JSON.stringify(k.address)}`);
  console.log(`${apply ? "shortened" : "would shorten"}: ${result.changes.length} listing(s); skipped for naming another state: ${result.skipped.length}`);
  console.log(apply ? "done." : "dry run; nothing changed. Add --apply to write.");
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
