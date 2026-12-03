"use client";

import { createContext, type ReactNode, useContext } from "react";
import { type CampusKey, DEFAULT_CAMPUS } from "@/lib/campus";

const Ctx = createContext<CampusKey>(DEFAULT_CAMPUS);

/** The campus the board's distances are measured from, for the cards and views that print them. */
export function CampusProvider({ campus, children }: { campus: CampusKey; children: ReactNode }) {
  return <Ctx.Provider value={campus}>{children}</Ctx.Provider>;
}

export function useCampus(): CampusKey {
  return useContext(Ctx);
}
