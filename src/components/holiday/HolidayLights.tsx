/**
 * A strand of string lights hung from the bottom edge of the header (or of
 * the announcement banner when one shows), for the holiday season
 * (src/lib/season.ts decides when; this only draws). It is a strip in the
 * page's flow, so it never sits over the announcement, a heading
 * or the filter bar, and it has no z-index, so the phone menu and every
 * dialog open over it. Nothing moves. The colours are the bulbs' own (maple,
 * an orange amber, the soft chart blue, pine) and are used nowhere else.
 */

const BULB = { maple: "#d4582c", amber: "#f0923a", blue: "#8fb8d8", pine: "#3d9470" } as const;
type BulbColour = keyof typeof BULB;

/** One tile: two swags pinned at 0, 160 and 320, the second a little deeper. */
const TILE = 320;
const TILES = 12; // 3840 px at full height: wider than any screen, cropped evenly on both sides
const TOP = 1;
const SWAGS = [
  { x: 0, dip: 19 },
  { x: 160, dip: 23 },
] as const;
const ORDER: readonly BulbColour[] = ["maple", "amber", "blue", "pine", "amber", "maple", "pine", "blue"];
/** A fixed, uneven lean so the bulbs don't hang like a ruler. */
const SWAY = [-12, 8, -5, 14, -9, 4, 11, -14];
const SCALE = 0.3;

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Four bulbs a swag, evenly along the wire (a quadratic from pin to pin through the dip). */
const BULBS = ORDER.map((colour, i) => {
  const swag = SWAGS[i < 4 ? 0 : 1];
  const t = ((i % 4) + 0.5) / 4;
  const x = swag.x + t * 160;
  const y = TOP + 2 * t * (1 - t) * (swag.dip - TOP);
  const lean = (Math.atan2(2 * (1 - 2 * t) * (swag.dip - TOP), 160) * 180) / Math.PI;
  const angle = lean * 0.35 + SWAY[i];
  // The halo is centred on the glass, not the socket.
  const rad = (angle * Math.PI) / 180;
  const drop = 44 * SCALE;
  return { colour, x: r2(x), y: r2(y), angle: r2(angle), glowX: r2(x - Math.sin(rad) * drop), glowY: r2(y + Math.cos(rad) * drop) };
});

export function HolidayLights() {
  return (
    <div aria-hidden="true" className="pointer-events-none flex h-8 justify-center overflow-x-clip md:h-10">
      <svg viewBox={`0 0 ${TILE * TILES} 40`} className="h-full w-auto max-w-none shrink-0 overflow-visible" focusable="false">
        <defs>
          {(Object.keys(BULB) as BulbColour[]).map((name) => (
            <radialGradient key={name} id={`holiday-glow-${name}`}>
              <stop offset="0" stopColor={BULB[name]} stopOpacity="0.6" />
              <stop offset="0.45" stopColor={BULB[name]} stopOpacity="0.17" />
              <stop offset="1" stopColor={BULB[name]} stopOpacity="0" />
            </radialGradient>
          ))}
          <g id="holiday-swag">
            <path
              d={`M0 ${TOP}Q80 ${SWAGS[0].dip} 160 ${TOP}Q240 ${SWAGS[1].dip} 320 ${TOP}`}
              fill="none"
              className="stroke-lake-deep"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {BULBS.map((b, i) => (
              <circle key={i} cx={b.glowX} cy={b.glowY} r={20} fill={`url(#holiday-glow-${b.colour})`} />
            ))}
            {BULBS.map((b, i) => (
              <g key={i} transform={`translate(${b.x} ${b.y}) rotate(${b.angle}) scale(${SCALE})`}>
                <rect x={-9} y={-3} width={18} height={21} rx={4} className="fill-lake-deep" />
                <path d="M-10 16C-23 30 -21 56 0 72C21 56 23 30 10 16Z" fill={BULB[b.colour]} />
                <ellipse cx={-7} cy={36} rx={3.5} ry={9} fill="#fff" opacity={0.42} transform="rotate(14 -7 36)" />
              </g>
            ))}
          </g>
        </defs>
        {Array.from({ length: TILES }, (_, i) => (
          <use key={i} href="#holiday-swag" x={i * TILE} />
        ))}
      </svg>
    </div>
  );
}
