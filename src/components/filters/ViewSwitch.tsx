"use client";

import { LayoutGrid, Map as MapIcon } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { MouseEvent } from "react";
import { BOARD_PATH, type BoardView, VIEW_PARAM, withQuery } from "@/lib/listing-filters";
import { useBoardView } from "./board-view";

/**
 * List | Map: Browse's two views of the same filtered listings. Each side is
 * a link to this page with `view` changed and everything else in the URL
 * (filters, campus, sort) left as it is, so nothing moves but the board. A
 * deep link's `id` is dropped: the listing it opened is closed by then. A
 * plain click goes through BoardViewProvider, which moves the switch at once
 * and shows the coming view's loading blocks; a modified click (new tab) is
 * left to the link.
 */
export function ViewSwitch({ className = "" }: { className?: string }) {
  const { view, go } = useBoardView();
  const params = useSearchParams();
  const href = (to: BoardView) => {
    const p = new URLSearchParams(params.toString());
    for (const k of ["id", "via", "save", VIEW_PARAM]) p.delete(k);
    if (to === "map") p.set(VIEW_PARAM, "map");
    return withQuery(BOARD_PATH, p);
  };
  const press = (to: BoardView) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (to !== view) go(to, href(to));
  };
  const side = (to: BoardView) => `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${view === to ? "bg-lake text-paper" : "text-ink-2 hover:text-lake"}`;
  return (
    <nav className={`flex shrink-0 rounded-lg border border-line bg-paper p-0.5 text-sm font-bold ${className}`} aria-label="View listings as">
      <Link href={href("list")} scroll={false} onClick={press("list")} aria-current={view === "list" ? "page" : undefined} className={side("list")}>
        <LayoutGrid className="h-4 w-4" aria-hidden /> List
      </Link>
      <Link href={href("map")} scroll={false} onClick={press("map")} aria-current={view === "map" ? "page" : undefined} className={side("map")}>
        <MapIcon className="h-4 w-4" aria-hidden /> Map
      </Link>
    </nav>
  );
}
