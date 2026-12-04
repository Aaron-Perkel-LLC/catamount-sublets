"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { newAccountEmail } from "@/lib/email-change";
import { adminChangeEmail, adminClearBounce, adminDeletePerson, adminSetBanned, adminSetNoEmail, adminSetTier } from "@/server/actions/admin";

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
 * Ban, Stop email, Make student/community, Change email and Delete for one person, with their prompts and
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

  /** Move them to a new address: asks for it, previews what changes, then confirms. */
  const changeEmail = (p: ActionPerson) => {
    const typed = prompt(`New sign-in address for ${p.name ?? p.email}. Their listing, alerts and history stay with the account; they're signed out everywhere.`, "");
    if (typed === null) return;
    const parsed = newAccountEmail.safeParse(typed);
    if (!parsed.success) return note(parsed.error.issues[0]?.message ?? "Check the address.");
    start(async () => {
      const dry = await adminChangeEmail(p.id, parsed.data, true);
      if (!dry.ok) return note(dry.error);
      const d = dry.data;
      const tierLine =
        d.tierAfter === d.tierBefore
          ? `They stay a ${d.tierAfter} account${d.keptStudentForListing ? " (the new address alone would make a community account, but they have a listing; make them community once it's gone)" : ""}.`
          : `They become a ${d.tierAfter} account (that's what the new address gets at sign-in).`;
      const lines = [
        `Change ${d.from} to ${d.to}?`,
        tierLine,
        d.contactEmailCleared ? `Listing #${d.listingId}'s contact email was the old address; it's cleared, so seekers reach the new one.` : null,
        d.newBouncing ? "Careful: mail to the new address has bounced before." : null,
      ].filter(Boolean);
      if (!confirm(lines.join("\n\n"))) return;
      const r = await adminChangeEmail(p.id, parsed.data, false);
      note(r.ok ? `${p.name ?? d.from} signs in with ${r.data.to} now.` : r.error);
      if (r.ok) router.refresh();
    });
  };

  /** Forget that an address bounces. */
  const clearBounce = (address: string) =>
    start(async () => {
      const r = await adminClearBounce(address);
      note(r.ok ? (r.data.cleared ? `Cleared. Mail to ${address} isn't treated as bouncing now; if Resend suppressed it, remove it under Suppressions there too.` : "It wasn't marked as bouncing.") : r.error);
      if (r.ok) router.refresh();
    });

  return { pending, start, ban, mail, tier, remove, changeEmail, clearBounce };
}
