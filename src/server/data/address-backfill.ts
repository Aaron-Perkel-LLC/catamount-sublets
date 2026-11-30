import { and, asc, eq, sql } from "drizzle-orm";
import type { DbOrTx } from "@/db";
import { listings } from "@/db/schema";
import { addressState, formatAddress } from "@/lib/format";

export interface AddressBackfill {
  /** Rows whose stored address is (or would be) replaced by its short form. */
  changes: { id: number; before: string; after: string }[];
  /** Rows left as they are because the address names a state other than Vermont. */
  skipped: { id: number; address: string; state: string }[];
  applied: boolean;
}

/**
 * The one-off behind scripts/admin/shorten-addresses.ts: every stored address
 * that is not already in its short form (formatAddress, the form the post
 * form stores) is rewritten to it. "280, Pearl Street, Burlington, Chittenden
 * County, Vermont, 05401, United States" becomes "280 Pearl Street,
 * Burlington"; the house number stays.
 *
 * Only `address` is written: lat/lon, the approximate area and updated_at
 * stay as they were (nothing about the place changed). An address naming a
 * state other than Vermont is reported and left alone. Without `apply`
 * nothing is written. Applying runs in one transaction over locked rows, and
 * a second run finds nothing to change.
 */
export async function shortenAddresses(db: DbOrTx, opts: { apply: boolean }): Promise<AddressBackfill> {
  const run = async (tx: DbOrTx): Promise<AddressBackfill> => {
    const all = tx.select({ id: listings.id, address: listings.address }).from(listings).orderBy(asc(listings.id));
    const rows = opts.apply ? await all.for("update") : await all;
    const result: AddressBackfill = { changes: [], skipped: [], applied: opts.apply };
    for (const row of rows) {
      const after = formatAddress(row.address);
      if (after === row.address || after === "") continue;
      const state = addressState(row.address);
      if (state !== null && state !== "VT") {
        result.skipped.push({ id: row.id, address: row.address, state });
        continue;
      }
      result.changes.push({ id: row.id, before: row.address, after });
      if (!opts.apply) continue;
      // updated_at kept as it was (drizzle's $onUpdate would bump it): nothing the poster sees as an edit happened.
      const written = await tx
        .update(listings)
        .set({ address: after, updatedAt: sql`${listings.updatedAt}` })
        .where(and(eq(listings.id, row.id), eq(listings.address, row.address)))
        .returning({ id: listings.id });
      if (written.length !== 1) throw new Error(`listing ${row.id} changed while the backfill ran; nothing was written`);
    }
    return result;
  };
  return opts.apply ? db.transaction((tx) => run(tx)) : run(db);
}
