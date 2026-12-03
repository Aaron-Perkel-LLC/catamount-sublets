/**
 * The mark, "roof cat": a lake-blue house with an arched door and a maple cat
 * lying over the ridge, one front paw hanging over the eave and a curled tail
 * down the other side. An original drawing, not the Catamount statue's pose.
 * The gap between cat and roof is empty, so it sits on any background. The
 * favicon (src/app/icon.svg) is the bolder version on a lake tile;
 * brand/mark-small.svg is the bolder drawing for 16–24 px.
 *
 * `lights` hangs a small swag of coloured lights across the front wall, under
 * the roofline and clear of the cat and the door: the holiday variant, which
 * only the per-request frames ask for (src/lib/season.ts). The dots are drawn
 * bold because a header logo is 32–36 px; the cat is never touched.
 */
export function Mark({ className = "h-8 w-8", lights = false }: { className?: string; lights?: boolean }) {
  return (
    <svg viewBox="6 28.5 216 216" className={className} aria-hidden="true" focusable="false">
      <path
        d="M64 231H192A3 3 0 0 0 195 228V136A3 3 0 0 0 194.12 133.88L130.12 69.88A3 3 0 0 0 125.88 69.88L61.88 133.88A3 3 0 0 0 61 136V228A3 3 0 0 0 64 231ZM116 228V196A12 12 0 0 1 140 196V228Z"
        fill="#1D4F73"
        fillRule="evenodd"
      />
      <path
        d="M84 105L124.5 64.5Q128 60.5 131.5 64.5L168 101C176 104 184 101 186 92C187 82 182 72 174 64C158 48 138 42 118 42C98 42 80 48 74 66C70 80 74 98 84 105Z"
        fill="#BC4C25"
      />
      <path
        d="M172 80C171 68 177 60 186 58C186 52 189 49 192 49C195 49 197 52 197 58C203 59 208 63 210 69L214 76Q216 80 213 83C211 88 206 90 200 91C192 93 186 96 180 97L172 94Z"
        fill="#BC4C25"
      />
      <path d="M180 62C179 56 182 53 185 54C187 55 188 57 188 59Z" fill="#BC4C25" />
      <path
        d="M78 70C62 86 50 112 47 138C45 164 44 188 34 198C26 206 16 200 20 190"
        fill="none"
        stroke="#BC4C25"
        strokeWidth="13"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M178 94C186 102 196 108 202 116C206 122 207 128 207 138"
        fill="none"
        stroke="#BC4C25"
        strokeWidth="14"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M200.5 145a8.5 7 0 1 0 17 0a8.5 7 0 1 0 -17 0Z" fill="#BC4C25" />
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
