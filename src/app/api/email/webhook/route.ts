import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { isPreviewDeployment } from "@/env";
import { resendWebhookSecret } from "@/server/digest-config";
import { log } from "@/server/log";
import { handleMailEvent, parseMailEvent, verifyWebhookSignature } from "@/server/services/mail-events";

export const runtime = "nodejs";

/**
 * The mail provider's webhook: bounces, suppressed sends and spam reports
 * (src/server/services/mail-events.ts). A POST from the provider, not a page
 * of ours, so no same-origin check: the signature over the raw body is the
 * whole authorisation. Anything other than a 2xx makes the provider retry,
 * so a bad signature is a 401 (and stays one), and a failure while handling
 * a good event is a 500 (and gets retried; handling is idempotent).
 */
export async function POST(request: Request) {
  // The provider's events are about production's mail. A preview never takes
  // them, whatever secret it was given: its database is a copy (docs/previews.md).
  if (isPreviewDeployment()) return text("Not here.", 404);
  const secret = resendWebhookSecret();
  if (!secret) {
    log.warn("mail_event.not_configured");
    return text("Not configured.", 503);
  }
  const body = await request.text();
  const h = request.headers;
  const signed = verifyWebhookSignature(
    { body, id: h.get("svix-id") ?? h.get("webhook-id"), timestamp: h.get("svix-timestamp") ?? h.get("webhook-timestamp"), signature: h.get("svix-signature") ?? h.get("webhook-signature") },
    secret,
  );
  if (!signed) {
    log.warn("mail_event.bad_signature");
    return text("Bad signature.", 401);
  }
  let event;
  try {
    event = parseMailEvent(JSON.parse(body));
  } catch {
    event = null;
  }
  if (!event) return text("Unreadable event.", 400);
  try {
    await handleMailEvent(await getDb(), event);
  } catch (error) {
    log.error("mail_event.failed", error, { type: event.type.slice(0, 40) });
    return text("Failed.", 500);
  }
  return text("OK", 200);
}

function text(body: string, status: number) {
  return new NextResponse(body, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
