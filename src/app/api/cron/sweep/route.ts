import { lt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { isPreviewDeployment } from "@/env";
import { NOT_PRODUCTION } from "@/server/http";
import { POSTER_MESSAGE_RETENTION_DAYS } from "@/lib/poster-message";
import { sweepPosterMessages } from "@/server/data/poster-messages";
import { getDb } from "@/db";
import { otpSends, rateLimit, rateLimitBuckets, verification } from "@/db/schema";
import { expiredBucketsBefore } from "@/server/rate-limit";
import { failStaleDigestSends } from "@/server/data/digest";
import { recordCronRun } from "@/server/data/cron-runs";
import { fillMissingAreas } from "@/server/data/my-listing";
import { log } from "@/server/log";
import { sweepRawUploads } from "@/server/services/admin";

export const runtime = "nodejs";

/**
 * Daily housekeeping (vercel.json): raw uploads nobody attached within a
 * day, expired one-time codes, lapsed rate-limit windows and code-send rows,
 * admin emails left pending an hour (their send was interrupted), which
 * are marked failed, and weekly-digest sends left pending a day (past the
 * catch-up runs and Resend's 24-hour idempotency window), also failed.
 * And the approximate area for any listing without one (fillMissingAreas:
 * it needs APP_SECRET, so it runs here).
 * Nothing user-visible is touched.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  // A preview runs on a copy of production: its crons never act (docs/previews.md).
  if (isPreviewDeployment()) return NextResponse.json(NOT_PRODUCTION);
  const db = await getDb();
  try {
    const summary = await sweep(db);
    await recordCronRun(db, "sweep", true, summary);
    return NextResponse.json(summary);
  } catch (error) {
    await recordCronRun(db, "sweep", false, {});
    throw error;
  }
}

async function sweep(db: Awaited<ReturnType<typeof getDb>>) {
  const dayAgo = new Date(Date.now() - 86_400_000);
  const raw = await sweepRawUploads();
  const codes = await db.delete(verification).where(lt(verification.expiresAt, new Date())).returning({ id: verification.id });
  const limits = await db.delete(rateLimit).where(sql`${rateLimit.lastRequest} < ${dayAgo.getTime()}`).returning({ key: rateLimit.key });
  const sends = await db.delete(otpSends).where(lt(otpSends.sentAt, dayAgo)).returning({ id: otpSends.id });
  const buckets = await db.delete(rateLimitBuckets).where(lt(rateLimitBuckets.windowStart, expiredBucketsBefore(new Date()))).returning({ key: rateLimitBuckets.key });
  const digestInterrupted = await failStaleDigestSends(db, dayAgo);
  const areas = await fillMissingAreas(db);
  // Relayed messages: stuck sends fail after an hour; every message goes after 180 days (the privacy page says so).
  const relay = await sweepPosterMessages(db, new Date(Date.now() - 3_600_000), new Date(Date.now() - POSTER_MESSAGE_RETENTION_DAYS * 86_400_000));
  const summary = {
    raw,
    codes: codes.length,
    limits: limits.length,
    sends: sends.length,
    buckets: buckets.length,
    digestInterrupted,
    areas,
    relayInterrupted: relay.failed,
    relayDeleted: relay.deleted,
  };
  log.info("cron.sweep", summary);
  return summary;
}
