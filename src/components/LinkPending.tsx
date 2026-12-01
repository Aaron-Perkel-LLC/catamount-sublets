"use client";

import { useLinkStatus } from "next/link";

/**
 * Inside a <Link>: a mark that fades in under it when the click hasn't been
 * answered after a beat. Most clicks land a prefetched loading screen first
 * and never show it; it is for the ones that don't (a link clicked before its
 * prefetch came back, a slow connection). Always rendered and absolutely
 * placed, so nothing moves; the Link must be positioned. `className` places
 * and colours it. The pulse holds still under reduced motion.
 */
export function LinkPending({ className }: { className: string }) {
  const { pending } = useLinkStatus();
  return (
    <span aria-hidden className={`pointer-events-none absolute transition-opacity duration-200 ${pending ? "opacity-100 delay-150" : "opacity-0"} ${className}`}>
      <span className={`block h-full w-full rounded-[inherit] bg-current ${pending ? "animate-pulse motion-reduce:animate-none" : ""}`} />
    </span>
  );
}
