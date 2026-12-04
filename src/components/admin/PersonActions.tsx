"use client";

import { Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { adminEmailNew } from "@/server/actions/admin-email";
import { useAdmin } from "./AdminShell";
import { type ActionPerson, usePersonActions } from "./usePersonActions";
import { BTN, BTN_DANGER, BTN_PRIMARY, LINK, MUTED } from "./ui";

/**
 * A person's page's buttons: write to them (a draft to their address alone,
 * in Email), and Ban, Stop email, Make student/community and Delete as the People table's ⋯ menu
 * does them, and Change email (here only: it's rare, and wants the page's context). No Ban or Delete for an admin or for yourself.
 */
export function PersonActions({ person, canManage }: { person: ActionPerson; canManage: boolean }) {
  const router = useRouter();
  const { href } = useAdmin();
  const [note, setNote] = useState<string | null>(null);
  const { pending, start, ban, mail, tier, remove, changeEmail } = usePersonActions({ note: setNote, onDeleted: () => router.replace(href("/admin/people")) });

  const write = () =>
    start(async () => {
      const r = await adminEmailNew({ audience: { kind: "address", email: person.email } });
      if (r.ok) router.push(href(`/admin/email/${r.data.id}`));
      else setNote(r.error);
    });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={BTN_PRIMARY} disabled={pending} onClick={write} title={person.banned ? "Banned: an email to them won't go" : undefined}>
          <Mail className="h-3.5 w-3.5" aria-hidden />
          Email
        </button>
        {canManage && (
          <>
            <button type="button" className={BTN} disabled={pending} onClick={() => mail(person)}>
              {person.noEmail ? "Allow email" : "Stop email"}
            </button>
            <button type="button" className={BTN} disabled={pending} onClick={() => ban(person)}>
              {person.banned ? "Unban" : "Ban…"}
            </button>
            <button type="button" className={BTN} disabled={pending} onClick={() => tier(person)}>
              {person.tier === "student" ? "Make community" : "Make student"}
            </button>
            <button type="button" className={BTN} disabled={pending} onClick={() => changeEmail(person)}>
              Change email…
            </button>
            <button type="button" className={BTN_DANGER} disabled={pending} onClick={() => remove(person)}>
              Delete…
            </button>
          </>
        )}
      </div>
      {note && (
        <p role="status" className={MUTED}>
          {note}
        </p>
      )}
    </div>
  );
}

/** Opens their listing in the admin's listing view, on this page. */
export function OpenPostButton({ id, children }: { id: number; children: React.ReactNode }) {
  const { openPost } = useAdmin();
  return (
    <button type="button" className={`${LINK} text-left`} onClick={() => void openPost(id)}>
      {children}
    </button>
  );
}

/** "Clear" beside an address that bounces: the person says it works again. */
export function ClearBounceButton({ address }: { address: string }) {
  const [note, setNote] = useState<string | null>(null);
  const { pending, clearBounce } = usePersonActions({ note: setNote });
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" className={`${LINK} min-h-0 font-normal`} disabled={pending} onClick={() => clearBounce(address)}>
        Clear
      </button>
      {note && (
        <span role="status" className={MUTED}>
          {note}
        </span>
      )}
    </span>
  );
}
