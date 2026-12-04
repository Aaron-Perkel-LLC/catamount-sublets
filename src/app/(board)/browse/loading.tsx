"use client";

import { useSearchParams } from "next/navigation";
import { BrowseSkeleton, MapSkeleton } from "@/components/Skeleton";
import { VIEW_PARAM } from "@/lib/listing-filters";

/** The blocks match the view that is on its way: cards for the list, one tall block for the map. */
export default function Loading() {
  return useSearchParams().get(VIEW_PARAM) === "map" ? <MapSkeleton /> : <BrowseSkeleton />;
}
