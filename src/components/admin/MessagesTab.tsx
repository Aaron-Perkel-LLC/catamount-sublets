"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { POSTER_MESSAGE_RETENTION_DAYS } from "@/lib/poster-message";
import { shortDate } from "@/lib/dates";
import { adminSetBanned } from "@/server/actions/admin";
import { useAdmin } from "./AdminShell";
import { Card, Empty } from "./Card";
import { Pill } from "./Pill";
import { LABEL, LINK, MUTED, NUM } from "./ui";

/** One relayed message, for the admin (PosterMessageRow with dates as strings). */
export interface RelayMessageDto {
  id: number;
  createdAt: string;
  status: "pending" | "sent" | "failed";
  error: string | null;
  body: string;
  /** The listing's number; kept after the listing is deleted (no foreign key). */
  listingId: number;
  listingGone: boolean;
  sender: { id: string; name: string | null; email: string; tier: "student" | "community"; banned: boolean };
  poster: { id: string; name: string | null };
}

export interface RelayAdminDto {
  messages: RelayMessageDto[];
  counts: { days: 7 | 30; sent: number; senders: number; listings: number }[];
}

const STATUS: Record<RelayMessageDto["status"], [tone: "good" | "warn" | "bad", label: string]> = { sent: ["good", "Sent"], pending: ["warn", "Sending"], failed: ["bad", "Failed"] };

/**
 * Messages community accounts sent posters through the relay: who, about
 * which listing, the text, and whether it went. For abuse review: Block
 * bans the sender (signed out at once, no more sign-in). Kept
 * POSTER_MESSAGE_RETENTION_DAYS days, then the daily sweep deletes them.
 */
export function MessagesTab({ relay }: { relay: RelayAdminDto }) {
  const router = useRouter();
  const { openPost } = useAdmin();
  const [pending, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);

  const block = (m: RelayMessageDto) => {
    const who = m.sender.name ? `${m.sender.name} (${m.sender.email})` : m.sender.email;
    if (!m.sender.banned && !confirm(`Block ${who}? They're signed out at once and can't sign in again.`)) return;
    start(async () => {
      const r = await adminSetBanned(m.sender.id, !m.sender.banned, m.sender.banned ? null : `Blocked from Messages (message #${m.id}).`);
      setNote(r.ok ? (m.sender.banned ? `Unblocked ${who}.` : `Blocked ${who}.`) : r.error);
      if (r.ok) router.refresh();
    });
  };

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Card title="Relayed messages" tip={`Messages from community accounts (addresses outside the schools) to posters, sent from the messages subdomain with Reply-To the sender. Kept ${POSTER_MESSAGE_RETENTION_DAYS} days.`}>
        <dl className="grid grid-cols-2 gap-3">
          {relay.counts.map((c) => (
            <div key={c.days} className="flex flex-col gap-0.5">
              <dt className={LABEL}>Last {c.days} days</dt>
              <dd>
                <span className={NUM}>{c.sent}</span> sent
                <span className={`block ${MUTED}`}>
                  {c.senders} sender{c.senders === 1 ? "" : "s"} · {c.listings} listing{c.listings === 1 ? "" : "s"}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </Card>
      {note && (
        <p role="status" className={MUTED}>
          {note}
        </p>
      )}
      {relay.messages.length === 0 ? (
        <Card>
          <Empty>No messages yet.</Empty>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {relay.messages.map((m) => (
            <li key={m.id}>
              <Card>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[13px]">
                  <span className="font-bold">{m.sender.name ?? m.sender.email}</span>
                  {m.sender.name && <span className="break-all text-ink-3">{m.sender.email}</span>}
                  {m.sender.tier === "student" && <Pill tone="info">Student now</Pill>}
                  <span className="text-ink-3">to {m.poster.name ?? "the poster"} about</span>
                  {m.listingGone ? (
                    <span className="text-ink-3">deleted #{m.listingId}</span>
                  ) : (
                    <button type="button" className={`${LINK} min-h-0`} onClick={() => void openPost(m.listingId)}>
                      #{m.listingId}
                    </button>
                  )}
                  <span className={`ml-auto ${LABEL} tabular-nums`}>{shortDate(new Date(m.createdAt))}</span>
                </div>
                <p className="text-sm whitespace-pre-wrap text-ink">{m.body}</p>
                <div className="flex flex-wrap items-center gap-3">
                  <Pill tone={STATUS[m.status][0]} title={m.error ?? undefined}>
                    {STATUS[m.status][1]}
                  </Pill>
                  {m.sender.banned && <Pill tone="bad">Sender blocked</Pill>}
                  <button type="button" className={`${LINK} ml-auto`} disabled={pending} onClick={() => block(m)}>
                    {m.sender.banned ? "Unblock sender" : "Block sender…"}
                  </button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
