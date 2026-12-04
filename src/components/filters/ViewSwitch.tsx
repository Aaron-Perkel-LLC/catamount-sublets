"use client";

import { LayoutGrid, Map as MapIcon } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LinkPending } from "@/components/LinkPending";
import { BOARD_PATH, type BoardView, VIEW_PARAM, withQuery } from "@/lib/listing-filters";

/**
 * List | Map: Browse's two views of the same filtered listings. Each side is
 * a link to this page with `view` changed and everything else in the URL
 * (filters, campus, sort) left as it is, so nothing moves but the board. A
 * deep link's `id` is dropped: the listing it opened is closed by then.
 */
export function ViewSwitch({ view, className = "" }: { view: BoardView; className?: string }) {
  const params = useSearchParams();
  const href = (to: BoardView) => {
    const p = new URLSearchParams(params.toString());
    for (const k of ["id", "via", "save", VIEW_PARAM]) p.delete(k);
    if (to === "map") p.set(VIEW_PARAM, "map");
    return withQuery(BOARD_PATH, p);
  };
  const side = (to: BoardView) =>
    `relative inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${view === to ? "bg-lake text-paper" : "text-ink-2 hover:text-lake"}`;
  return (
    <nav className={`flex shrink-0 rounded-lg border border-line bg-paper p-0.5 text-sm font-bold ${className}`} aria-label="View listings as">
      <Link href={href("list")} scroll={false} aria-current={view === "list" ? "page" : undefined} className={side("list")}>
        <LayoutGrid className="h-4 w-4" aria-hidden /> List
        <LinkPending className="inset-x-3 bottom-0.5 h-0.5 rounded-full text-maple" />
      </Link>
      <Link href={href("map")} scroll={false} aria-current={view === "map" ? "page" : undefined} className={side("map")}>
        <MapIcon className="h-4 w-4" aria-hidden /> Map
        <LinkPending className="inset-x-3 bottom-0.5 h-0.5 rounded-full text-maple" />
      </Link>
    </nav>
  );
}
