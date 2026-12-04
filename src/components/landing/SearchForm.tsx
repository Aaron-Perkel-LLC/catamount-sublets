"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { CAMPUSES } from "@/config/site";
import { CAMPUS_PARAM, type CampusKey } from "@/lib/campus";
import { formatMoney } from "@/lib/format";
import { landingCountKey, landingSearchQuery, MAX_RENT_CHOICES } from "@/lib/landing-search";
import { filterSearchParams, withQuery } from "@/lib/listing-filters";

/**
 * The front page's quick search. A plain GET form onto Browse, so it works
 * before any script loads; with script it opens Browse on the exact query
 * string Browse writes itself, shows how many sublets the choices match and
 * switches the button off when that is none. `counts` is null when the board
 * could not be read: then it is just the form.
 */
export function SearchForm({
  semesters,
  campus: initialCampus,
  counts,
}: {
  semesters: { code: string; name: string }[];
  campus: CampusKey;
  counts: Record<string, number> | null;
}) {
  const router = useRouter();
  const [semester, setSemester] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [campus, setCampus] = useState<string>(initialCampus);

  // With no choice made there is nothing to match: the button just opens Browse.
  const filtered = semester !== "" || maxPrice !== "";
  const matches = filtered ? counts?.[landingCountKey(semester, maxPrice)] : undefined;
  const none = matches === 0;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (none) return;
    router.push(withQuery("/browse", filterSearchParams(landingSearchQuery(semester, maxPrice, campus))));
  };

  return (
    <form action="/browse" method="get" onSubmit={onSubmit} className="flex flex-col gap-2.5">
      <label className="flex flex-col gap-1 text-sm font-bold text-ink-2">
        Semester
        <select name="semester" value={semester} onChange={(e) => setSemester(e.target.value)} className="field font-normal">
          <option value="">Any semester</option>
          {semesters.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2.5">
        <label className="flex flex-col gap-1 text-sm font-bold text-ink-2">
          Rent per room
          <select name="max_price" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className="field font-normal">
            <option value="">Any</option>
            {MAX_RENT_CHOICES.map((n) => (
              <option key={n} value={n}>
                Up to {formatMoney(n)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-ink-2">
          Distance from
          <select name={CAMPUS_PARAM} value={campus} onChange={(e) => setCampus(e.target.value)} className="field font-normal">
            {CAMPUSES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {/* Without script the form itself is sent: a price filter is a range on Browse, so the cap goes with a floor of 0 (dropped there when the cap is Any). */}
      <input type="hidden" name="min_price" value="0" />
      <button type="submit" disabled={none} className="btn-primary mt-1 py-3 disabled:cursor-not-allowed disabled:bg-ink-3 disabled:opacity-100">
        {matches === undefined ? "Browse sublets" : none ? "No sublets match" : `See ${matches} sublet${matches === 1 ? "" : "s"}`}
      </button>
      <p role="status" className="text-center text-sm text-ink-3 empty:hidden">
        {none ? "Nothing up for that yet. Try a wider search." : ""}
      </p>
    </form>
  );
}
