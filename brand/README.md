# Logo and brand

The mark is a house holding a view of the lake at sunset: a sky-blue gable, navy mountains, the sun with a lighter rim going down behind one cream wave, and the lake below. There is no door. Replace these together:

| File | What |
|---|---|
| `src/components/Mark.tsx` | The inline SVG beside the name in every header (the small drawing) |
| `src/app/icon.svg` | Browser tab icon (the small drawing) |
| `src/app/favicon.ico` | 16, 32 and 48 px, from the small drawing |
| `src/app/apple-icon.png` | 180 px, on a lake tile |
| `public/og-default.png` | 1200×630 default link preview |
| `public/story-default.png` | 1080×1920 default story image |

The vector masters are in this folder:

| File | What |
|---|---|
| `mark.svg` | The mark, for light backgrounds |
| `mark-small.svg` | The same drawing with a bigger sun and a heavier wave, for 16–44 px |
| `mark-keyline.svg` | The mark with a cream line around the house, for dark backgrounds; the drawing inside is unchanged |
| `mark-on-lake.svg` | The keyline mark on a rounded lake tile |
| `mark-mono-lake.svg`, `mark-mono-ink.svg`, `mark-mono-cream.svg` | One colour: the house with the ridge, the sun's rim and the wave cut out (cream is for dark backgrounds) |
| `mark-small-mono-*.svg` | One colour at small sizes |

The house is never filled cream and the sun's rim is 22 units on the 800-unit drawing; derive new files from `mark.svg`, never redraw it.

## Colours

| Token | Hex | Used for |
|---|---|---|
| lake | `#1D4F73` | mark, wordmark, dark backgrounds |
| maple | `#BC4C25` | accents |
| cream | `#F7F3EC` | backgrounds |
| ink | `#1C2328` | text, one-colour print |

The wordmark is Bricolage Grotesque 700.

## Don't

No cat or other animal in the mark, no green and gold, no athletics styling, and nothing that reads as a university's identity. Keep the footer line saying the site is not affiliated with the schools.
