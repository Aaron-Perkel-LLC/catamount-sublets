import { NextResponse } from "next/server";
import { isPreviewDeployment } from "@/env";
import { NOT_PRODUCTION } from "@/server/http";
import { getDb } from "@/db";
import { recordCronRun } from "@/server/data/cron-runs";
import { digestClock, runDigest } from "@/server/services/digest";

export const runtime = "nodejs";
/** The run stops claiming people at RUN_BUDGET_MS (240 s); the next catch-up hour finishes the rest. */
export const maxDuration = 300;

/**
 * The weekly digest (vercel.json: every hour, on the hour). Vercel runs in
 * UTC, so the route decides for itself: it acts only on the digest morning,
 * Eastern, and only while the admin switch is on and nothing blocks it
 * (src/server/services/digest.ts). Every other firing returns at once,
 * before opening the database: a query would wake the suspended Neon compute
 * for its five-minute idle window, every hour, for nothing. So only the
 * digest morning's runs are recorded in Admin → System.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  // A preview runs on a copy of production: its crons never act (docs/previews.md).
  if (isPreviewDeployment()) return NextResponse.json(NOT_PRODUCTION);
  const clock = digestClock(new Date());
  if (!clock.act) return NextResponse.json({ acted: false, reason: clock.reason });
  const db = await getDb();
  try {
    const summary = await runDigest(db);
    await recordCronRun(db, "digest", true, summary);
    return NextResponse.json(summary);
  } catch (error) {
    await recordCronRun(db, "digest", false, {});
    throw error;
  }
}
