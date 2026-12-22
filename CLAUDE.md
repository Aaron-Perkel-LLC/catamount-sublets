# CLAUDE.md

Guidance for Claude Code working in this repository.

## What this is

Burlington Sublets (burlingtonsublets.com; until the rename, Catamount Sublets at catamountsublets.com, which redirects: `FORMER_DOMAINS`): students post one sublet listing each and browse the others by price, semester, distance from campus and amenities, on a grid or a map. Anyone can browse without signing in, seeing an approximate area and no address, poster or contact (unless the admin keeps a listing to students; posters have no switch). Students (UVM NetID addresses, Champlain addresses, and addresses the admin approved) sign in to see the rest and to post; anyone else can sign in with any email as a **community** account, which sees exactly what a signed-out visitor sees, saves searches and messages posters through a relay. Listings can also be shared through a public preview link. It replaces "UVM Sublets", a PHP app on UVM hosting whose code is linked read-only at `sublets-legacy/` for reference. **`PLAN.md` is the migration plan and the status board**; keep its Status table current when a phase changes state.

Stack: Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, npm, `src/`. Neon Postgres through Drizzle (`casing: "snake_case"`, migrations in `drizzle/`). better-auth with the email-OTP and admin plugins. Resend for mail. Two Vercel Blob stores (private `uploads`, public `media`). MapLibre GL. vitest + PGlite for tests.

## Commands

```bash
npm run dev
npm run build        # gate 1: typecheck + build
npm test             # gate 2: vitest, in-process PGlite Postgres
npm run lint
npm run db:generate  # drizzle-kit: schema → drizzle/NNNN_*.sql (read the SQL before committing)
npm run db:migrate   # applies migrations to DATABASE_URL_UNPOOLED
npm run email:dev    # react-email preview on :3001
```

## Hard rules

1. **Ask before anything external or irreversible**: sending email, DNS, the Silk server or its database, writes to the production database, buying or upgrading a plan, deleting data anywhere.
2. **No real user data in the repo.** `*.sql`, `.env*` (except `.env.example`), `legacy-images/`, `opt-outs.txt` are gitignored; the migration inputs lived in a private folder outside every checkout. Check `git status` before every commit.
3. **No PII in logs.** `no-console` is an ESLint error under `src/`; `src/server/log.ts` takes ids, never emails, codes or contact fields. Next.js server-function logging is off in `next.config.ts`.
4. **Names and addresses come from `src/config/site.ts`.** (The one exception is the digest footer's postal address: the `MAILING_ADDRESS` env var, read only in the `server-only` `src/server/digest-config.ts`, because the repo is public.) Never spell out the product name, domain, mail addresses or the Instagram handle in code or templates. Nothing may say "UVM", "Champlain", "NetID" or "CAS", or the former name, outside that file and the allow rule (`src/lib/auth-allow.ts`); copy reads `ACCESS` and `SCHOOLS`.
5. **Who may sign in, and with which tier, is `assertEmailAllowed(db, email)`** (`src/server/auth/allow.ts`: the shared rule in `src/lib/auth-allow.ts`, approvals, the vendored disposable-domain list), called from the better-auth before-hook on the send-code endpoints *and* from the user-create database hook, which stores `user.tier` and takes the new-community-account limits. Both, always.
6. **Authorisation lives in the data-access layer.** Every mutating function takes the acting user's id and filters by it; a zero-row update is a 404. `requireAdmin()` is the first line of every admin action.
7. **Every input is a zod schema** shared by the Server Action and the form.
8. **Photos**: raw uploads go to the private store; only sharp output (ICC kept, everything else stripped) reaches the public store. The server chooses pathnames. Never serve a raw upload.
9. **The public surface is `toPublicListing()`** (`PublicListing` in `src/server/data/public-listings.ts`: price as typed, its basis (per room or whole place) and the per-room price, negotiable, semester, size (rooms available, bedrooms, bathrooms, roommates), utilities, amenities, posted N days ago, photos, generated title, neighborhood, distance from the approximate area and the ~150 m area itself; never the description or anything derived from it). The area is keyed by the place (`fuzzedArea(lat, lon)`, a 50 m grid cell), never the listing, so listings in one house share it. What a request may see is decided in one place, **`getViewer()`** (`src/server/viewer.ts`: anonymous / community / student / admin, from `src/lib/viewer.ts`); never branch on "is there a session" to decide what to show. Every path for anonymous and community viewers (pages, client props, route handlers, Server Actions, map data, sitemap, metadata, digest) takes `PublicListing` (or the digest's `shareCardLines` subset), never `ListingDto`, and their queries go through `listingFilterWhere(…, "public")` / `audienceWhere("public")`; contact details only through `contactDetails()`, which returns null below student. `shareCardLines()` is its share-card subset (price, per room for several rooms, with the size chip and any whole-place total in the facts; negotiable, semester, size, distance); it goes out for signed-in-only listings too, so it must not grow. Adding a field to either publishes it.
10. **Dates are Eastern where the product says a "day"**: event dedupe keys, "posted N days ago", the activity chart's buckets. `src/lib/dates.ts` pins `America/New_York`; Vercel runs UTC.

## Conventions

- Server-only modules under `src/server/`; `src/lib/` is safe for both sides.
- Mutations are Server Actions in `src/server/actions/`; Route Handlers only for the beacon, uploads, auth, the share-card image, the crons, the two RFC 8058 one-click unsubscribes, the digest's and the admin's group email's, and the mail provider's bounce webhook (`/api/email/webhook`, signed; src/server/services/mail-events.ts) (POSTs from the mail provider, so they can't be Server Actions).
- The admin's email goes through `src/server/services/email.ts` and nowhere else: a draft is checked, then `startSend()` freezes its recipients into `email_deliveries` (an email leaves `draft` once, under a row lock) and `drain()` sends one message per recipient under its own provider idempotency key. Nothing is ever sent to a banned account; nobody marked Stop email is in a group email, and one written to them alone needs the recorded "Send anyway". A group email always carries the one-click unsubscribe and the postal address and goes from `SITE.mailFromGroup`. Never add a second way to send.
- The message relay (`src/server/services/poster-message.ts`) is the only other way mail is sent for someone: a community account's message to a poster about their listing, from `SITE.mailFromMessages` on its own messages subdomain (`SITE.mailMessagesDomain`, key `RESEND_MESSAGES_API_KEY`), Reply-To the sender. Only the poster's outside-messages switch stops it; Stop email does not (Stop email means "no group mail"). Never route admin email through it, or it through anything else.
- The weekly digest matches through `newBoardListings()` (in `public-listings.ts`), which is Browse's own query for the recipient's audience (their tier, read from the account) narrowed by date and owner, and saved searches store Browse's query string. Never add a second filter path or format, or the email and the site disagree. Digest listings show `shareCardLines()` fields only.
- Saved listings (the heart, `/saved`) go through `src/server/data/saved-listings.ts`: what an account may save and is shown is its own board (`audienceWhere()` for its level), a community account gets `PublicListing`, and a save that is off their board is only ever a count. Posters and the admin are never shown who saved what.
- A listing whose poster's mail bounces is off the board (`posterReachableWhere()` in `publicListingWhere()`), keyed by the address seekers reach them at (`reachAddressSql()`: contact email, else the account's). `undeliverable_addresses` is written only by the webhook and cleared by sign-in, the admin's Clear, or in effect Change email.
- A preview deployment runs on its own copy of the production database (`docs/previews.md`), so it is fenced in by `isPreviewDeployment()` (`src/env.ts`): `sendMail()` reaches only the admin there (others' single messages are redirected to the admin, bulk kinds are held), crons and the bounce webhook do nothing, and storage writes under `preview/` and deletes only from it. Anything new that acts on a real person or a production file (a new mail path, cron, webhook, external call or delete) must ask the same question. Only a preview build migrates its database (`scripts/vercel-build.ts`); production's migrations stay by hand.
- Data access in `src/server/data/`, one module per table family, returning DTOs that never include another user's email or id.
- Tests next to the code as `*.test.ts`; data tests boot PGlite and run the real migrations (`src/db/test-db.ts`).
- For new features, design from what I need first, then decide what existing code to keep. Don't start from the existing code.
- Commit messages: imperative, one line of what and why.
- **What's new:** every PR with a user-visible change adds an entry to `src/content/changelog.ts` in the same PR (date, title, 1–3 plain sentences, optional link; student-facing only), or says in the PR why not.
