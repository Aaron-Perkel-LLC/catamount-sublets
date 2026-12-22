import { useId } from "react";

const HOUSE =
  "M64 231H192A3 3 0 0 0 195 228V136A3 3 0 0 0 194.12 133.88L130.12 69.88A3 3 0 0 0 125.88 69.88L61.88 133.88A3 3 0 0 0 61 136V228A3 3 0 0 0 64 231Z";
const DOOR = "M116 228V196A12 12 0 0 1 140 196V228Z";
const FRONT = "translate(-12 22) scale(0.9)";
const BACK = "translate(74 12) scale(0.72)";

/**
 * The mark: two houses, a maple one behind a lake-blue one with an arched
 * door. It stands unless a drawn logo replaces it; change the paths here,
 * src/app/icon.svg, favicon.ico, apple-icon.png and the two defaults in
 * public/ together (brand/README.md).
 *
 * The gap between the houses is cut out with a mask, not painted, because the
 * mark sits on both the white header and the cream page.
 *
 * `lights` hangs a small swag of coloured lights across the front house's
 * wall, under the roofline and clear of the door: the holiday variant, which
 * only the per-request frames ask for (src/lib/season.ts). The dots are drawn
 * bold because a header logo is 32–36 px.
 */
export function Mark({ className = "h-8 w-8", lights = false }: { className?: string; lights?: boolean }) {
  const gap = useId();
  return (
    <svg viewBox="41 58 176 176" className={className} aria-hidden="true" focusable="false">
      <mask id={gap} maskUnits="userSpaceOnUse" x="41" y="58" width="176" height="176">
        <rect x="41" y="58" width="176" height="176" fill="#fff" />
        <path d={HOUSE} transform={FRONT} fill="#000" stroke="#000" strokeWidth="12" />
      </mask>
      {/* The mask is on a plain group: on the path it would take the path's own transform. */}
      <g mask={`url(#${gap})`}>
        <path d={HOUSE} transform={BACK} fill="#BC4C25" />
      </g>
      <g transform={FRONT}>
        <path d={`${HOUSE}${DOOR}`} fill="#1D4F73" fillRule="evenodd" />
        {lights && (
          <g>
            <path d="M67 143Q128 171 189 143" fill="none" stroke="#0F2C41" strokeWidth="3" strokeLinecap="round" />
            <circle cx="84" cy="153" r="8.5" fill="#F0923A" />
            <circle cx="113" cy="160" r="8.5" fill="#F7F3EC" />
            <circle cx="143" cy="160" r="8.5" fill="#8FB8D8" />
            <circle cx="172" cy="153" r="8.5" fill="#F0923A" />
          </g>
        )}
      </g>
    </svg>
  );
}
