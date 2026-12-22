import { useId } from "react";

const HOUSE = "M388,12Q400,0 412,12L790,390Q800,400 800,414V780Q800,800 780,800H20Q0,800 0,780V414Q0,400 10,390Z";

/**
 * The mark: a cream house whose lower half is a view of the lake, with the
 * mountains behind, the sun going down between them and an arched door on the
 * waterline. This is the small drawing (brand/mark-small.svg), with a bigger
 * sun and a heavier wave than brand/mark.svg, because a header logo is
 * 32–36 px. Change it together with src/app/icon.svg, favicon.ico,
 * apple-icon.png and the two defaults in public/ (brand/README.md).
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
        <path d={HOUSE} fill="#F7F3EC" />
        <path d="M-20,530L110,400L190,480L400,270L610,480L690,400L820,530V820H-20Z" fill="#163E5A" />
        <circle cx="400" cy="600" r="194" fill="#BC4C25" stroke="#DD7A45" strokeWidth="36" />
        <path
          d="M-20,590C70,625 140,650 220,650C360,650 540,540 680,540C730,540 780,550 820,565V820H-20Z"
          fill="#1D4F73"
          stroke="#F7F3EC"
          strokeWidth="40"
        />
        <path d="M364,800V736A36,36 0 0 1 436,736V800Z" fill="#26699B" />
        {lights && (
          <g>
            <path d="M150,330L400,80L650,330" fill="none" stroke="#0F2C41" strokeWidth="10" strokeLinejoin="round" />
            <circle cx="225" cy="262" r="26" fill="#F0923A" />
            <circle cx="315" cy="172" r="26" fill="#8FB8D8" />
            <circle cx="485" cy="172" r="26" fill="#BC4C25" />
            <circle cx="575" cy="262" r="26" fill="#8FB8D8" />
          </g>
        )}
      </g>
    </svg>
  );
}
