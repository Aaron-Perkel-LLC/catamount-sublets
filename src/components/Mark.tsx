/**
 * The mark. PLACEHOLDER: a plain lake-blue house with an arched door, standing
 * in until the new logo is drawn; replace the paths here, src/app/icon.svg,
 * favicon.ico, apple-icon.png and the two defaults in public/ together
 * (brand/README.md).
 *
 * `lights` hangs a small swag of coloured lights across the front wall, under
 * the roofline and clear of the door: the holiday variant, which only the
 * per-request frames ask for (src/lib/season.ts). The dots are drawn bold
 * because a header logo is 32–36 px.
 */
export function Mark({ className = "h-8 w-8", lights = false }: { className?: string; lights?: boolean }) {
  return (
    <svg viewBox="38 60 180 180" className={className} aria-hidden="true" focusable="false">
      <path
        d="M64 231H192A3 3 0 0 0 195 228V136A3 3 0 0 0 194.12 133.88L130.12 69.88A3 3 0 0 0 125.88 69.88L61.88 133.88A3 3 0 0 0 61 136V228A3 3 0 0 0 64 231ZM116 228V196A12 12 0 0 1 140 196V228Z"
        fill="#1D4F73"
        fillRule="evenodd"
      />
      {lights && (
        <g>
          <path d="M67 143Q128 171 189 143" fill="none" stroke="#0F2C41" strokeWidth="3" strokeLinecap="round" />
          <circle cx="84" cy="153" r="7.5" fill="#F0923A" />
          <circle cx="113" cy="160" r="7.5" fill="#F7F3EC" />
          <circle cx="143" cy="160" r="7.5" fill="#8FB8D8" />
          <circle cx="172" cy="153" r="7.5" fill="#F0923A" />
        </g>
      )}
    </svg>
  );
}
