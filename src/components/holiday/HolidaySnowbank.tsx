/**
 * A snowbank along the top of the footer, for the holiday season
 * (src/lib/season.ts decides when; this only draws). The footer below it is
 * paper white while it is up, so the hill is the top of one white field. The
 * shape stretches to the page's width; the hairline along its edge keeps its
 * weight.
 */
const EDGE = "M0 30C150 30 250 8 420 8C640 8 720 34 900 30C1040 27 1120 22 1200 24";

export function HolidaySnowbank() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 1200 48" preserveAspectRatio="none" className="pointer-events-none -mb-px block h-8 w-full shrink-0 md:h-12">
      <path d={`${EDGE}V48H0Z`} className="fill-paper" />
      <path d={EDGE} fill="none" className="stroke-line" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
