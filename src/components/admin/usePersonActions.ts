"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { adminDeletePerson, adminSetBanned, adminSetNoEmail, adminSetTier } from "@/server/actions/admin";

/** What the account actions need to know about a person. */
export interface ActionPerson {
  id: string;
  email: string;
  name: string | null;
  banned: boolean;
  noEmail: boolean;
  /** Student (a school address, or approved) or community (any other address: the public view, the relay, no posting). */
  tier: "student" | "community";
}

/**
 * Ban, Stop email, Make student/community and Delete for one person, with their prompts and
 * confirmations: the People table's ⋯ menu and a person's own page use the
 * same words. `note` gets what to say after; `onDeleted` runs after a
 * delete instead of a refresh (a person's page has nothing left to show).
 */
export function usePersonActions({ note, onDeleted }: { note: (text: string) => void; onDeleted?: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  const ban = (p: ActionPerson) => {
    const reason = p.banned ? null : prompt("Reason (kept in the database, never shown to them):", "Banned by the admin.");
    if (!p.banned && reason === null) return;
    start(async () => {
      const r = await adminSetBanned(p.id, !p.banned, reason);
      note(r.ok ? (p.banned ? "Unbanned." : "Banned, signed out everywhere, and their listing is off the board.") : r.error);
      if (r.ok) router.refresh();
    });
  };

  const mail = (p: ActionPerson) =>
    start(async () => {
      const r = await adminSetNoEmail(p.id, !p.noEmail);
      note(r.ok ? (p.noEmail ? `${p.name ?? p.email} will get announcement emails again.` : `${p.name ?? p.email} will get no more announcement emails.`) : r.error);
      if (r.ok) router.refresh();
    });

  const tier = (p: ActionPerson) =>
    start(async () => {
      const next = p.tier === "student" ? "community" : "student";
      const r = await adminSetTier(p.id, next);
      note(r.ok ? `${p.name ?? p.email} is a ${next} account now, and signed out so it takes effect.` : r.error);
      if (r.ok) router.refresh();
    });

  const remove = (p: ActionPerson) =>
    start(async () => {
      const dry = await adminDeletePerson(p.id, true);
      if (!dry.ok) return note(dry.error);
      const d = dry.data;
      const who = p.name ? `${p.name} (${d.email})` : d.email;
      if (!confirm(`Delete ${who}? Their account, ${d.listingId ? `listing #${d.listingId} with ${d.photos} photo(s) (its ${d.events} activity events stay, with no name or email)` : "no listing"}, ${d.sessions} session(s)${d.messages ? `, the ${d.messages} email(s) you sent them` : ""}${d.relayMessages ? `, ${d.relayMessages} relayed message(s)` : ""}. This cannot be undone.`)) return;
      const r = await adminDeletePerson(p.id, false);
      note(r.ok ? `Deleted ${p.name ?? r.data.email}.` : r.error);
      if (!r.ok) return;
      if (onDeleted) onDeleted();
      else router.refresh();
    });

  return { pending, start, ban, mail, tier, remove };
}
