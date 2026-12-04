import type { ReactElement } from "react";
import { render } from "@react-email/components";
import { Resend } from "resend";
import { SITE } from "@/config/site";
import { ADMIN_INBOX, ALLOWED_EMAILS } from "@/config/site";
import { isPreviewDeployment, isProductionEnv } from "@/env";
import { log } from "@/server/log";

/**
 * Every outbound email goes through sendMail(). It returns false on failure
 * (logged, never thrown).
 *
 * Outside production, no RESEND_API_KEY means "console mode": the message is
 * printed with a [mail:console] prefix instead of sent. src/instrumentation.ts
 * refuses to boot production without a key, so a code can never land in
 * production logs.
 *
 * One-time codes are sent directly and synchronously from the auth hook;
 * the admin's group email goes through src/server/services/email.ts, which
 * paces itself, so a code is never queued behind a bulk send.
 */

export type MailKind = "login_code" | "admin_notice" | "access_request" | "welcome" | "email_direct" | "email_group" | "outcome_ask" | "digest" | "poster_message";

/**
 * Print instead of send only on a developer's machine. On Vercel (preview or
 * production) a missing key is a failed send that the person sees, never a
 * code written to a log: that is how the 8 October preview "lost" its codes.
 */
export function consoleMode(): boolean {
  if (process.env.VERCEL || isProductionEnv()) return false;
  // Off Vercel, a key alone is not enough: `next dev` with a key in .env.local
  // must still print. The admin scripts set MAIL_LIVE=1 when they mean it.
  return !(process.env.RESEND_API_KEY && process.env.MAIL_LIVE === "1");
}

/**
 * Addresses that exist only in seeds, fixtures and examples. They never reach
 * Resend from any environment: three of them bounced on 8 October when a
 * local run had a real key.
 */
export function isTestAddress(email: string): boolean {
  const e = email.trim().toLowerCase();
  return /^(seed\d*|test\d*|poster|other|viewer|optout|gone|jsmith)@/.test(e) || /@(example\.(com|org|net)|localhost)$/.test(e) || /\.(test|invalid|example|localhost)$/.test(e);
}

/**
 * What a preview deployment does with a message (docs/previews.md). A preview
 * runs on a copy of the production database, so every address in it is a real
 * person's, and nothing it sends may reach them:
 *
 * - to the admin's own address(es): sent as written, so the admin can sign in;
 * - one message from one action (a code, a relayed message, a note to one
 *   person): sent to the admin instead, with who it was for in the subject.
 *   A code for any account therefore lands in the admin's inbox, which is how
 *   the admin tries a preview as a student or a community account, and why
 *   nobody else can sign in to one;
 * - mail that goes to many people at once (group email, digest, "still
 *   available?", welcome): held. Reported as sent so the flow can be checked,
 *   but nothing leaves: a group email redirected to one inbox would spend the
 *   account's daily sending allowance, which sign-in codes share.
 *
 * Decided here, in the one function all mail goes through, from the
 * environment alone: no setting, database row or key can turn it off.
 */
export type PreviewRoute = { action: "send" } | { action: "redirect"; to: string } | { action: "hold" } | { action: "refuse" };

const BULK_KINDS: ReadonlySet<MailKind> = new Set(["email_group", "digest", "outcome_ask", "welcome"]);

export function previewRoute(kind: MailKind, to: string): PreviewRoute {
  if (ALLOWED_EMAILS.includes(to.trim().toLowerCase())) return { action: "send" };
  if (BULK_KINDS.has(kind)) return { action: "hold" };
  return ADMIN_INBOX ? { action: "redirect", to: ADMIN_INBOX } : { action: "refuse" };
}

/** For the boot log and the admin: how mail will go out from this process. */
export function mailMode(): "resend" | "console" | "unconfigured" {
  if (consoleMode()) return "console";
  return process.env.RESEND_API_KEY ? "resend" : "unconfigured";
}

/** Under vitest, mail is collected here instead of printed, so tests can assert on it. */
export const sentInTests: { to: string; subject: string; kind: MailKind; text: string; html: string; from: string; headers: Record<string, string>; replyTo?: string; idempotencyKey?: string }[] = [];

/**
 * Codes come from the transactional sender, the admin's notices from their
 * own, the notes signed by the author from the author, the weekly digest and
 * the admin's group email from the updates subdomain, and the message relay
 * from the messages subdomain, so codes', bulk mail's and people's messages'
 * reputations each stay apart from the others'.
 */
export function senderFor(kind: MailKind): string {
  if (kind === "digest") return SITE.mailFromDigest;
  if (kind === "email_group") return SITE.mailFromGroup;
  if (kind === "poster_message") return SITE.mailFromMessages;
  if (kind === "welcome" || kind === "email_direct" || kind === "outcome_ask") return SITE.mailFromPersonal;
  if (kind === "admin_notice" || kind === "access_request") return SITE.mailFromNotices;
  return SITE.mailFrom;
}

/**
 * The kinds that go from a subdomain with that subdomain's own key, and the
 * key's name: the digest and the admin's group email from updates, the
 * message relay from messages.
 */
export function subdomainKeyName(kind: MailKind): "RESEND_DIGEST_API_KEY" | "RESEND_MESSAGES_API_KEY" | null {
  if (kind === "digest" || kind === "email_group") return "RESEND_DIGEST_API_KEY";
  if (kind === "poster_message") return "RESEND_MESSAGES_API_KEY";
  return null;
}

/**
 * The key a message goes out with. A subdomain's is passed in by the caller
 * (digestResendKey() or messagesResendKey(), server-only, each scoped in
 * Resend to its subdomain); everything else uses the root-scoped
 * RESEND_API_KEY. No fallback for a subdomain's: another domain's key can't
 * send from it, and the relay must never go out from the address that sends
 * codes. (This file stays importable by the admin scripts, so it does not
 * read those keys itself.)
 */
export function apiKeyFor(kind: MailKind, subdomainKey: string | undefined): { key: string | undefined; name: string } {
  const name = subdomainKeyName(kind);
  return name ? { key: subdomainKey, name } : { key: process.env.RESEND_API_KEY, name: "RESEND_API_KEY" };
}

const clients = new Map<string, Resend>();
function resend(key: string): Resend {
  let c = clients.get(key);
  if (!c) clients.set(key, (c = new Resend(key)));
  return c;
}

export interface SendMailArgs {
  to: string;
  subject: string;
  react: ReactElement;
  kind: MailKind;
  /** Defaults to the support address on every message; null sends none. */
  replyTo?: string | null;
  /** Correlation id for the log line (a listing id, an email and delivery id); never an address. */
  ref?: string | number;
  /** The plain-text part, when the template writes its own; otherwise it is rendered from `react`. */
  text?: string;
  /** Sent to Resend as Idempotency-Key: a repeat with the same key is not sent twice. */
  idempotencyKey?: string;
  /**
   * An https link that unsubscribes on POST (RFC 8058). Sent as
   * List-Unsubscribe (with the mailto as a fallback) plus
   * List-Unsubscribe-Post, so mail clients can offer one-click unsubscribe.
   */
  oneClickUnsubscribeUrl?: string;
  /** Kinds "digest" and "email_group": the updates subdomain's sending key (digestResendKey()); kind "poster_message": the messages subdomain's (messagesResendKey()). Required there; ignored otherwise. */
  apiKey?: string;
}

/** The unsubscribe headers for a kind of mail; none for codes and the admin's own notes. */
export function unsubscribeHeaders(kind: MailKind, oneClickUrl?: string): Record<string, string> {
  const mailto = `<mailto:${SITE.supportEmail}?subject=unsubscribe>`;
  if (oneClickUrl) return { "List-Unsubscribe": `<${oneClickUrl}>, ${mailto}`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
  // Relationship mail still says how to stop it; a code does not need the header.
  if (kind === "welcome" || kind === "outcome_ask") return { "List-Unsubscribe": mailto };
  return {};
}

export interface SendMailResult {
  ok: boolean;
  id?: string;
  /** Why it was not sent, for the admin's screen and the record; never logged with the address. */
  error?: string;
  /** The provider's name for the failure ("rate_limit_exceeded", "validation_error"…), or "threw" when the request itself failed. */
  code?: string;
}

/** The id a held preview message reports in place of the provider's. */
export const PREVIEW_HELD_ID = "preview-held";

export async function sendMail(args: SendMailArgs): Promise<SendMailResult> {
  if (isTestAddress(args.to) && !consoleMode() && !process.env.VITEST) {
    log.warn("mail.refused_test_address", { kind: args.kind, ref: args.ref });
    return { ok: false, error: "Refused: that is a seed or example address." };
  }
  let to = args.to;
  let subject = args.subject;
  if (isPreviewDeployment()) {
    const route = previewRoute(args.kind, args.to);
    if (route.action === "refuse") {
      log.warn("mail.preview_refused", { kind: args.kind, ref: args.ref });
      return { ok: false, error: "Refused: a preview only sends to the admin, and no admin address is set here." };
    }
    if (route.action === "hold") {
      log.info("mail.preview_held", { kind: args.kind, ref: args.ref });
      return { ok: true, id: PREVIEW_HELD_ID };
    }
    if (route.action === "redirect") {
      to = route.to;
      subject = `[Preview, for ${args.to}] ${args.subject}`;
      log.info("mail.preview_redirected", { kind: args.kind, ref: args.ref });
    }
  }
  const html = await render(args.react);
  const text = args.text ?? (await render(args.react, { plainText: true }));
  const from = senderFor(args.kind);
  const replyTo = args.replyTo === null ? undefined : (args.replyTo ?? SITE.mailReplyTo);
  const headers = { "X-Entity-Ref-ID": `${args.kind}:${args.ref ?? ""}`, ...unsubscribeHeaders(args.kind, args.oneClickUnsubscribeUrl) };

  if (consoleMode()) {
    if (process.env.VITEST) {
      sentInTests.push({ to, subject, kind: args.kind, text, html, from, headers, replyTo, idempotencyKey: args.idempotencyKey });
      return { ok: true, id: "test" };
    }
    // Development only (see consoleMode): the whole message, code included.
    // eslint-disable-next-line no-console
    console.log(`[mail:console] kind=${args.kind} from=${from} to=${to}\nSubject: ${subject}\n\n${text}\n`);
    return { ok: true, id: "console" };
  }

  const { key, name: keyName } = apiKeyFor(args.kind, args.apiKey);
  if (!key) {
    log.error("mail.not_configured", new Error(`${keyName} is not set`), { kind: args.kind, ref: args.ref });
    return { ok: false, error: `Mail is not configured here (no ${keyName}).` };
  }

  try {
    const send = () =>
      resend(key).emails.send(
        {
          from,
          to,
          subject,
          html,
          text,
          replyTo,
          headers,
        },
        args.idempotencyKey ? { idempotencyKey: args.idempotencyKey } : undefined,
      );
    // Resend's per-second API limit is shared by the whole account; a refused
    // request was not sent, so waiting and asking again cannot double-send.
    let { data, error } = await send();
    for (let attempt = 1; error?.name === "rate_limit_exceeded" && attempt <= 3; attempt++) {
      await new Promise((res) => setTimeout(res, 1000 * attempt));
      ({ data, error } = await send());
    }
    if (error) {
      log.error("mail.send_failed", new Error(error.message), { kind: args.kind, ref: args.ref });
      return { ok: false, error: error.message || error.name || "Resend refused the message.", code: error.name };
    }
    log.info("mail.sent", { kind: args.kind, ref: args.ref, id: data?.id });
    return { ok: true, id: data?.id };
  } catch (error) {
    log.error("mail.send_threw", error, { kind: args.kind, ref: args.ref });
    return { ok: false, error: error instanceof Error ? error.message : "The send failed.", code: "threw" };
  }
}
