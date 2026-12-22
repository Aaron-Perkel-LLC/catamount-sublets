import { useId } from "react";

const HOUSE = "M388,12Q400,0 412,12L790,390Q800,400 800,414V780Q800,800 780,800H20Q0,800 0,780V414Q0,400 10,390Z";

/**
 * The mark: a house holding a view of the lake at sunset. A sky-blue gable,
 * navy mountains, the sun with a lighter rim going down behind one cream
 * wave, and the lake below. This is the small drawing (brand/mark-small.svg):
 * the same picture as brand/mark.svg with a bigger sun and a heavier wave,
 * because a header logo is 32–36 px. Change it together with
 * src/app/icon.svg, favicon.ico, apple-icon.png and the two defaults in
 * public/ (brand/README.md).
 *
 * `lights` hangs a string of coloured lights along the roofline: the holiday
 * variant, which only the per-request frames ask for (src/lib/season.ts).
 */
export function Mark({ className = "h-8 w-8", lights = false }: { className?: string; lights?: boolean }) {
  const clip = useId();
  return (
    <svg viewBox="0 0 800 800" className={className} aria-hidden="true" focusable="false">
      <clipPath id={clip}>
        <path d={HOUSE} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <path d="M0,0H800V800H0Z" fill="#26699b" />
        <path
          d="M-20,510L110,380L190,460L400,250L610,460L690,380L820,510V820H-20Z"
          fill="#163e5a"
          stroke="#163e5a"
          strokeWidth="20"
          strokeLinejoin="round"
        />
        <circle cx="400" cy="600" r="192.4" fill="#dd7a45" />
        <circle cx="400" cy="600" r="163.8" fill="#bc4c25" />
        <path
          d="M-20,590C70,625 140,650 220,650C360,650 540,540 680,540C730,540 780,550 820,565V820H-20Z"
          fill="#1d4f73"
          stroke="#f7f3ec"
          strokeWidth="40"
        />
        {lights && (
          <g>
            <path d="M150,330L400,80L650,330" fill="none" stroke="#0F2C41" strokeWidth="10" strokeLinejoin="round" />
            <circle cx="225" cy="262" r="26" fill="#F0923A" />
            <circle cx="315" cy="172" r="26" fill="#F7F3EC" />
            <circle cx="485" cy="172" r="26" fill="#F0923A" />
            <circle cx="575" cy="262" r="26" fill="#F7F3EC" />
          </g>
        )}
      </g>
    </svg>
  );
}
