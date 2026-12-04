"use client";

import { ArrowDownUp } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useTransition } from "react";
import { LISTING_SORTS, LISTING_SORT_VALUES, type ListingSort } from "@/lib/options";
import { useBoardView } from "./board-view";
import { ViewSwitch } from "./ViewSwitch";

/** Changing the sort: a replace of the query, in a transition so the board stays up while it re-renders. */
function useSortChange(): (value: string) => void {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();
  return (value) => {
    const p = new URLSearchParams(params.toString());
    p.delete("id");
    p.delete("via");
    if (value === "newest") p.delete("sort");
    else p.set("sort", value);
    const s = p.toString();
    startTransition(() => router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false }));
  };
}

const options = LISTING_SORT_VALUES.map((k) => (
  <option key={k} value={k}>
    {LISTING_SORTS[k]}
  </option>
));

/**
 * The phone's sort, beside the Filters button (Browse passes it to FilterBar):
 * a square button the size of Filters with the native select laid over it,
 * so a tap opens the phone's own picker. A dot when the order isn't the default.
 */
export function SortIconSelect({ sort }: { sort: ListingSort }) {
  const change = useSortChange();
  return (
    <label className="relative inline-flex w-11 shrink-0 items-center justify-center self-stretch rounded-lg border border-line bg-paper text-ink-2 focus-within:border-lake focus-within:text-lake focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus hover:border-lake hover:text-lake">
      <ArrowDownUp aria-hidden className="size-4" />
      {sort !== "newest" && <span aria-hidden className="absolute top-1.5 right-1.5 size-2 rounded-full bg-maple" />}
      <select aria-label="Sort" className="absolute inset-0 cursor-pointer appearance-none opacity-0" value={sort} onChange={(e) => change(e.target.value)}>
        {options}
      </select>
    </label>
  );
}

/**
 * "12 Spring 2027 sublets match these filters" with anything the page puts
 * beside it (the alerts button), and from 769 px the sort select (the list
 * only: a map has no order) and the List/Map switch, which stays in the same
 * place in both views. On a phone the count and the alerts share one line and
 * the sort is the icon beside Filters, so the board starts two rows down
 * instead of four; on the phone's map the line is left out (the count is
 * still the page's heading for a screen reader) so the map starts higher.
 */
export function SortBar({ count, semesterName, filtered, sort, children }: { count: number; semesterName?: string; filtered: boolean; sort: ListingSort; children?: ReactNode }) {
  const change = useSortChange();
  const heading = `${count} ${semesterName ? `${semesterName} ` : ""}sublet${count === 1 ? "" : "s"}${filtered ? ` match${count === 1 ? "es" : ""} these filters` : ""}`;
  // The view the switch is showing, so the sort leaves and returns with the press, not with the server.
  const map = useBoardView().view === "map";
  return (
    <div className={`flex items-center justify-between gap-3 ${map ? "max-md:contents" : ""}`}>
      <h1 className={`min-w-0 text-lg font-bold md:text-xl ${map ? "max-md:sr-only" : ""}`}>{heading}</h1>
      <div className={`flex shrink-0 items-center gap-3 ${map ? "max-md:hidden" : ""}`}>
        {children}
        {!map && (
          <label className="hidden items-center gap-2 text-sm md:flex">
            <span className="text-ink-2">Sort</span>
            <select className="field w-auto py-1.5" value={sort} onChange={(e) => change(e.target.value)}>
              {options}
            </select>
          </label>
        )}
        <ViewSwitch className="hidden md:flex" />
      </div>
    </div>
  );
}
