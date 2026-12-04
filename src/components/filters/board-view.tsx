"use client";

import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useMemo, useOptimistic, useState, useTransition } from "react";
import { BoardBones } from "@/components/Skeleton";
import type { BoardView } from "@/lib/listing-filters";

interface BoardViewState {
  /** The view on screen, or the one a press on the switch is bringing in. */
  view: BoardView;
  /** True from a press on the switch until the other view has arrived. */
  switching: boolean;
  /** Go to the other view at `href`. */
  go: (to: BoardView, href: string) => void;
  /**
   * The distance slider's value in miles as it stands in the filter bar,
   * mid-drag included, or undefined at "Any distance". The map draws its
   * range ring from this, so the ring follows the thumb before the filter
   * is applied.
   */
  ringMiles: number | undefined;
  setRingMiles: (miles: number | undefined) => void;
}

const Ctx = createContext<BoardViewState | null>(null);

/**
 * Browse's List/Map switch changes only the query string, so Next shows no
 * loading.tsx for it (that is for arriving at the page). This fills the gap:
 * a press moves the switch at once and puts the loading blocks of the view
 * that is coming where the board is (BoardBody), until the server's render
 * lands. The filters, count and switch stay up throughout. It also carries
 * the distance slider's live value from the filter bar to the map's ring.
 */
export function BoardViewProvider({ view, maxDistance, children }: { view: BoardView; maxDistance: number | undefined; children: ReactNode }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(view);
  const [ringMiles, setRingMiles] = useState(maxDistance);
  const state = useMemo<BoardViewState>(
    () => ({
      view: shown,
      switching: shown !== view,
      go: (to, href) =>
        startTransition(() => {
          setShown(to);
          router.push(href, { scroll: false });
        }),
      ringMiles,
      setRingMiles,
    }),
    [shown, view, router, setShown, ringMiles],
  );
  return <Ctx value={state}>{children}</Ctx>;
}

export function useBoardView(): BoardViewState {
  const state = useContext(Ctx);
  if (!state) throw new Error("useBoardView outside BoardViewProvider");
  return state;
}

/** The board itself (the cards or the map): swapped for the coming view's loading blocks while the switch is in flight. */
export function BoardBody({ children }: { children: ReactNode }) {
  const { view, switching } = useBoardView();
  return switching ? <BoardBones view={view} /> : children;
}
