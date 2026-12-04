import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Card, Empty } from "@/components/admin/Card";
import { ClearBounceButton, OpenPostButton, PersonActions } from "@/components/admin/PersonActions";
import { Pill } from "@/components/admin/Pill";
import { CARD, LABEL, LINK, MUTED, NUM, ZERO, num } from "@/components/admin/ui";
import { getDb } from "@/db";
import { type AdminSearchParams, param } from "@/lib/admin-page";
import { resolveRange } from "@/lib/admin-range";
import { daysBetweenDates, easternDate, postedAgo, shortDate } from "@/lib/dates";
import { LEFT_OUT_REASONS, type LeftOutReason } from "@/lib/email";
import { LISTING_STATUSES, type ListingStatus } from "@/lib/options";
import { requireAdminPage } from "@/server/auth";
import { personProfile } from "@/server/data/admin-person";
import type { Undeliverable } from "@/server/data/undeliverable";
import { UNDELIVERABLE_REASONS } from "@/lib/undeliverable";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DELIVERY: Record<string, { label: string; tone: "good" | "bad" | "muted" | "info" }> = {
  sent: { label: "Sent", tone: "good" },
  failed: { label: "Failed", tone: "bad" },
  left_out: { label: "Left out", tone: "muted" },
  queued: { label: "Queued", tone: "info" },
  sending: { label: "Sending", tone: "info" },
};

/** "Oct 9 · 53 days ago": a date and how long ago in Eastern days. */
function when(d: Date | null, now: Date): ReactNode {
  if (!d) return <span className="text-ink-3">Never</span>;
  const days = daysBetweenDates(easternDate(d), easternDate(now));
  const ago = days <= 0 ? "today" : days === 1 ? "yesterday" : `${num(days)} days ago`;
  return (
    <>
      {shortDate(d, now)} <span className="text-ink-3">· {ago}</span>
    </>
  );
}

/** A bounce on record for an address: when, what the mail server said, and Clear. */
function Bounce({ b, now }: { b: Undeliverable; now: Date }) {
  return (
    <span className="inline-flex flex-col items-end gap-0.5">
      <span>
        <span className="font-semibold text-error-ink">{UNDELIVERABLE_REASONS[b.reason] ?? b.reason}</span> since {shortDate(b.firstAt, now)}
        {b.events > 1 ? <span className="text-ink-3"> · {num(b.events)} times, last {shortDate(b.lastAt, now)}</span> : null}
      </span>
      {b.detail && <span className="text-xs text-ink-3">{b.detail}</span>}
      <ClearBounceButton address={b.address} />
    </span>
  );
}

/** A label and its value, one row of a card's facts. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-9 items-baseline justify-between gap-4 border-b border-line-light py-1.5 last:border-b-0">
      <dt className="shrink-0 text-[13px] text-ink-2">{label}</dt>
      <dd className="min-w-0 text-right text-[13px] break-words text-ink">{children}</dd>
    </div>
  );
}

/**
 * One person: who they are, when they joined and were last around, their
 * listing and how it is doing over the range, their alerts, the email you
 * sent them and any access request from their address; with the People
 * table's actions. Reached from a name in People, All listings, Find, or a
 * listing's "Posted by". Never what they viewed or contacted: see
 * personProfile.
 */
export default async function AdminPerson({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: AdminSearchParams }) {
  const { id } = await params;
  const me = await requireAdminPage(`/admin/people/${id}`);
  if (!UUID.test(id)) notFound();
  const sp = await searchParams;
  const r = resolveRange({ range: param(sp, "range"), from: param(sp, "from"), to: param(sp, "to") });
  const p = await personProfile(await getDb(), id.toLowerCase(), r);
  if (!p) notFound();
  const now = new Date();
  const l = p.listing;
  // Admin links keep the date range, as the frame's own do.
  const keepQ = new URLSearchParams();
  for (const k of ["range", "from", "to"]) {
    const v = param(sp, k);
    if (v) keepQ.set(k, v);
  }
  const keep = keepQ.size ? `?${keepQ}` : "";
  const typed = [p.firstName, p.lastName].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-4">
      <Link href={`/admin/people${keep}`} className={`${LINK} self-start font-normal`}>
        ← People
      </Link>

      <section className={`${CARD} flex flex-col gap-3 p-4`} aria-label="Person">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={`text-xl leading-7 font-bold ${p.name ? "text-ink" : "break-all text-ink-2"}`}>{p.name ?? p.email}</h2>
            {p.role === "admin" && <Pill tone="info">Admin</Pill>}
            {p.legacyNetid && <Pill>Migrated</Pill>}
            {p.role !== "admin" && p.tier === "community" && (
              <Pill tone="warn" title="Signed in with an address outside the schools: sees the public board, can message posters, can't post">
                Community
              </Pill>
            )}
            {p.banned && <Pill tone="bad">Banned</Pill>}
            {p.noEmail && <Pill>No email</Pill>}
            {p.bounce && (
              <Pill tone="bad" title="Mail to this address bounces: they can't get a sign-in code">
                Email bounces
              </Pill>
            )}
          </div>
          {p.name && <p className="text-sm break-all text-ink-2">{p.email}</p>}
          <p className={MUTED}>
            Joined {shortDate(p.createdAt, now)} ({postedAgo(p.createdAt, now)}) · last seen {p.lastSeenAt ? postedAgo(p.lastSeenAt, now) : "never"}
          </p>
        </div>
        <PersonActions person={{ id: p.id, email: p.email, name: p.name, banned: p.banned, noEmail: p.noEmail, tier: p.tier }} canManage={p.id !== me.id && p.role !== "admin"} />
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Account">
          <dl>
            <Row label="Joined">{when(p.createdAt, now)}</Row>
            <Row label="Last sign-in">{when(p.lastLoginAt, now)}</Row>
            <Row label="Last seen">{when(p.lastSeenAt, now)}</Row>
            <Row label="Signed in on">{p.sessions === 0 ? <span className="text-ink-3">No devices</span> : `${num(p.sessions)} device${p.sessions === 1 ? "" : "s"}`}</Row>
            <Row label="Email">
              {p.bounce ? <Bounce b={p.bounce} now={now} /> : <span className="text-ink-3">No bounces</span>}
            </Row>
            {p.contactEmail && (
              <Row label="Listing contact email">
                <span className="break-all">{p.contactEmail.address}</span>
                {p.contactEmail.bounce && (
                  <span className="block">
                    <Bounce b={p.contactEmail.bounce} now={now} />
                  </span>
                )}
              </Row>
            )}
            <Row label="Name they typed">{typed || <span className="text-ink-3">Not asked yet</span>}</Row>
            {p.legacyNetid && <Row label="Old site login">{p.legacyNetid}</Row>}
            <Row label="Announcement email">
              {p.noEmail ? (
                <>
                  Stopped{p.noEmailAt ? ` ${shortDate(p.noEmailAt, now)}` : ""}
                  <span className="text-ink-3"> · {p.noEmailSource === "unsubscribe" ? "their unsubscribe link" : p.noEmailSource === "complaint" ? "they reported one as spam" : "by you"}</span>
                </>
              ) : (
                "Gets it"
              )}
            </Row>
            {p.banned && <Row label="Ban reason">{p.banReason ?? "None given"}</Row>}
            <Row label="Account id">
              <span className="font-mono text-xs break-all text-ink-3">{p.id}</span>
            </Row>
          </dl>
        </Card>

        <Card title="Listing" tip={l ? `Views, people who got in touch, shares and share-link arrivals over the range (${r.label}).` : undefined}>
          {l ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <OpenPostButton id={l.id}>
                  #{l.id} · {l.shortAddress}
                </OpenPostButton>
                <p className="text-[13px] text-ink-2">
                  {l.priceText}
                  {l.roomsLabel ? ` · ${l.roomsLabel}` : ""} · {l.semesterLabel}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Pill tone={l.status === "open" ? "good" : l.status === "taken" ? "info" : "muted"}>{LISTING_STATUSES[l.status as ListingStatus] ?? l.status}</Pill>
                  {l.onBoard ? <Pill tone="outline">On the board</Pill> : <Pill tone="warn">Not on the board</Pill>}
                  {l.hidden && <Pill tone="warn">Hidden</Pill>}
                  {l.unreachable && (
                    <Pill tone="bad" title="Mail to the address seekers reach them at bounces. It comes back when they sign in, or when you clear the bounce or change their email.">
                      Poster unreachable
                    </Pill>
                  )}
                  {l.signedInOnly && <Pill tone="outline">Students only</Pill>}
                  {l.legacyImport && <Pill tone="outline">From the old site</Pill>}
                </div>
                <p className={MUTED}>
                  Posted {shortDate(l.postedAt, now)} ({postedAgo(l.postedAt, now)}) · {num(l.photos)} photo{l.photos === 1 ? "" : "s"}
                  {l.confirmedAvailableAt ? ` · confirmed available ${postedAgo(l.confirmedAvailableAt, now)}` : ""}
                </p>
              </div>
              <dl className="grid grid-cols-4 gap-2">
                {(
                  [
                    ["Views", l.numbers.views],
                    ["Got in touch", l.numbers.contacts],
                    ["Shares", l.numbers.shares],
                    ["Arrivals", l.numbers.arrivals],
                  ] as const
                ).map(([label, n]) => (
                  <div key={label} className="flex flex-col gap-0.5">
                    <dt className={LABEL}>{label}</dt>
                    <dd className={`text-base ${n === 0 ? ZERO : NUM}`}>{num(n)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : (
            <Empty>No listing.</Empty>
          )}
        </Card>

        <Card title="Alerts" tip="The weekly digest and the searches it matches. A search opens on Browse as they saved it.">
          <dl>
            <Row label="Weekly digest">{p.alerts.on ? <>On{p.alerts.onSince ? <span className="text-ink-3"> · since {shortDate(p.alerts.onSince, now)}</span> : null}</> : <span className="text-ink-3">Off</span>}</Row>
            <Row label="Digests sent">
              {num(p.alerts.digestsSent)}
              {p.alerts.lastDigestAt ? <span className="text-ink-3"> · last {shortDate(p.alerts.lastDigestAt, now)}</span> : null}
            </Row>
          </dl>
          {p.alerts.searches.length > 0 ? (
            <ul className="flex flex-col">
              {p.alerts.searches.map((s) => (
                <li key={s.query}>
                  <Link href={`/browse?${s.query}`} className={`${LINK} font-normal`}>
                    {s.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No saved searches.</Empty>
          )}
        </Card>

        <Card title="Email from you" tip="Every email you sent that reached them or left them out, newest first (tests to yourself not counted).">
          {p.emails.length > 0 ? (
            <ul className="flex flex-col">
              {p.emails.map((e) => {
                const d = DELIVERY[e.status] ?? { label: e.status, tone: "muted" as const };
                const why = e.status === "left_out" && e.reason ? (LEFT_OUT_REASONS[e.reason as LeftOutReason] ?? e.reason) : e.status === "failed" ? e.reason : null;
                return (
                  <li key={e.id} className="flex min-h-9 items-center justify-between gap-3 border-b border-line-light py-1 last:border-b-0">
                    <span className="flex min-w-0 flex-col">
                      <Link href={`/admin/email/${e.id}${keep}`} className={`${LINK} min-h-0 truncate font-normal`}>
                        {e.subject || "(no subject)"}
                      </Link>
                      <span className="truncate text-xs text-ink-3">{e.group ? `To ${e.to}` : "To them alone"}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-[13px] tabular-nums text-ink-3">
                      {e.at ? shortDate(e.at, now) : null}
                      <Pill tone={d.tone} title={why ?? undefined}>
                        {d.label}
                      </Pill>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty>None yet.</Empty>
          )}
        </Card>

        {p.requests.length > 0 && (
          <Card title="Requests from this address">
            <ul className="flex flex-col">
              {p.requests.map((q) => (
                <li key={q.id} className="flex min-h-9 items-center justify-between gap-3 text-[13px]">
                  <span>{q.kind === "school" ? "School request" : "Access request"}</span>
                  <span className="flex items-center gap-2 tabular-nums text-ink-3">
                    {shortDate(q.createdAt, now)}
                    {q.handledAt ? <Pill>Handled</Pill> : <Pill tone="warn">Waiting</Pill>}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
