import type { CSSProperties } from "react";

/**
 * A slow, sparse snowfall behind the top of the front page, for the holiday
 * season (src/lib/season.ts decides when; this only draws). The parent must
 * be `relative isolate`: the layer is absolutely placed at -z-10, so it falls
 * behind the text and the board, and it fades out before the cards below.
 *
 * No script: each flake is a full-height column with a dot at its foot, and
 * `snow-fall` (globals.css) slides the column down from above the layer, a
 * transform only. With reduced motion nothing moves and each flake rests at
 * its own height. The flakes come from a seeded generator, so the server
 * renders the same ones every time.
 */

const SNOW = "#a3c2dc";
const COUNT = 24;

/** mulberry32: a tiny seeded generator, the same sequence on every run. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

const FLAKES = (() => {
  const rand = seeded(2026);
  return Array.from({ length: COUNT }, (_, i) => {
    const size = rand();
    const duration = 16 + rand() * 14; // seconds for the full fall
    return {
      // One per equal slice of the width, placed unevenly inside it, so they never bunch up.
      left: r1(((i + 0.15 + rand() * 0.7) / COUNT) * 100),
      size: r1(4 + size * size * 5),
      opacity: r1(0.35 + rand() * 0.45),
      duration: r1(duration),
      // Already part-way down on the first frame, so the sky is never empty.
      delay: r1(rand() * duration),
      // Where it rests when nothing moves: 8–88% of the way down.
      rest: Math.round(8 + rand() * 80),
    };
  });
})();

export function HolidaySnow() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[44rem] overflow-hidden [mask-image:linear-gradient(to_bottom,black_65%,transparent)] md:h-[38rem]"
    >
      {FLAKES.map((f, i) => (
        <span
          key={i}
          // Every other flake sits out on a phone, where the full set is too busy.
          className={`absolute inset-y-0 w-0 will-change-transform motion-safe:animate-snow-fall motion-reduce:translate-y-(--rest) ${i % 2 ? "hidden sm:block" : ""}`}
          style={{ left: `${f.left}%`, "--rest": `${f.rest - 100}%`, animationDuration: `${f.duration}s`, animationDelay: `-${f.delay}s` } as CSSProperties}
        >
          <span className="absolute bottom-0 rounded-full" style={{ width: f.size, height: f.size, opacity: f.opacity, background: SNOW }} />
        </span>
      ))}
    </div>
  );
}
