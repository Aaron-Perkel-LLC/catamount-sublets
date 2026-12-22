# Security notes

How the community tier is held apart from students (first section), then
dependency advisories we have looked at and left in place on purpose, with
why each is unreachable here and what would change that. Check the advisory
list whenever `npm audit` reports one of them, and when the "revisit"
condition happens.

## Community accounts (phase 31, built 18 Nov 2026, ported onto main 30 Nov)

Anyone can sign in now. An address at a school in `SCHOOLS`
(`src/config/site.ts`: `netid@uvm.edu`, any `@mymail.champlain.edu` or
`@champlain.edu`), the admin's own, or one the admin approved, makes a
**student** account; any other address a **community** account. The tier is
set once, by `assertEmailAllowed()` in the user-create hook, and stored on
`user.tier` (default `community`, so a path that forgets fails closed). Only
the admin changes it (People → Make student / Make community, or approving a
request; revoking an approval makes it community again), and that ends the
account's sessions, so the change takes effect on the next request.
Migration 0017 adds the column and makes every account before it a student.

- **What they see.** Exactly what a signed-out visitor sees. Every read path
  asks `getViewer()` (`src/server/viewer.ts`), never "is there a session":
  Browse, Map and the listing page give anonymous and community viewers
  `PublicListing` only; `contactDetails()` returns null below student
  whatever the listing; the digest runs each recipient's own audience
  (`recipientAudience()`, from the account at send time; a missing account
  is public); the beacon records a community account's events only on public
  listings and never a contact event, so it can't probe hidden ids. Listings
  kept to students are off their board; the share link still shows its card
  (price, semester, size, distance), as it does signed out.
- **Held by.** `src/app/(board)/public-pages.test.ts` (community cases beside
  the signed-out ones, including a bogus tier), `src/server/data/listings.test.ts`
  (contact details), `src/server/services/community.test.ts` (posting, digest,
  tier switch) and `npm run check:public-leaks`, which now also requests
  every page with a community session cookie and calls the contact panel's
  Server Action over HTTP by its build id (student as the positive control).
  `check:deployment-leaks` stays signed-out only: a community session on a
  real deployment would mean creating one on a real database.
- **They can't post.** `/post` explains; every posting service
  (`src/server/services/listing.ts`), `/api/upload` and `/api/geocode` refuse
  below student.
- **Sign-in abuse.** Throwaway domains are refused (domain or any parent) from
  the vendored [disposable-email-domains](https://github.com/disposable-email-domains/disposable-email-domains)
  blocklist (CC0), pinned to a commit in
  `src/server/auth/disposable-domains.ts` (10,487 domains at 41ba782, re-pinned
  30 Nov 2026), server-only (not in any client bundle). Refresh with
  `npm run update:disposable-domains -- <sha>` and review the diff; the script
  refuses a short list and any school or big-provider domain. New community
  accounts are capped at 3 per network (IPv4 address, IPv6 /64) per day and 20 an hour site-wide
  (`RATE_LIMITS.communityAccount*`), counted in the create hook, after a
  correct code, so a refusal tells only the mailbox owner and nothing reveals
  whether an address has an account. Students never count against either.
- **The message relay** (`src/server/services/poster-message.ts`). Community
  accounts only; public, open listings only. The poster's "Messages from
  people outside UVM/Champlain" switch on My post (on by default) is the only
  thing that stops it. **Stop email does not**: Stop email means "no group
  mail from the admin", and a relayed message is someone asking about the
  poster's own listing, which they put up to be asked about. Banned posters'
  listings are off the board, so they get none. Messages are 20–1500 characters with
  no links (refused, not stripped); 5 per sender a day, 1 per sender per
  listing a day, 10 per listing a day. Sent from
  `relay@messages.burlingtonsublets.com` with `RESEND_MESSAGES_API_KEY`, never
  the root domain that sends sign-in codes or the `updates.` subdomain that
  sends bulk mail, so spam reports on one kind can't touch another's
  delivery; no key means no send (`relayBlockers()`), never a fallback.
  Reply-To is the sender, so the poster's address stays hidden until they
  reply. The email labels the sender as outside the schools, carries a scam
  warning, and never names the address. Each message is stored (sender,
  poster, listing, text, status) for 180 days, then the daily sweep deletes
  it; admin → Messages lists them and Block bans the sender.
- **Sessions are read from the database on every request**
  (`getSessionUser` passes `disableCookieCache`), so a ban, a tier switch, an
  approval or a revocation takes effect on the next request; better-auth's
  five-minute signed cookie cache would otherwise keep the old session alive
  (`src/server/auth/session.test.ts` proves both).
- **Names can't be links.** `checkName` refuses a name a mail client would
  link, and the relay refuses one saved before that rule, because the name
  goes into the email's subject and body. The relay's link check is strict on
  purpose (any scheme, `www.`, any letters-only TLD, after NFKC folding);
  "St.John" without a space is refused with a hint.
- **Group email names its tier.** Admin → Email asks which accounts for
  every group (posters on the board, a semester's posters, all accounts, the
  survey): Students, the default; Community accounts; or Students and
  community. Hand-picked people and one address are exactly who was named.
  `resolveAudience()` narrows by `user.tier` after the group is worked out,
  so someone of another tier is not in the group at all (not "left out").
  An email saved before phase 31 has no tier and reads as students
  (`tierOf()`, decided by the group's kind, never by whether a tier is
  stored), so no old draft reaches community accounts.
- **Known gaps, accepted:** plus and dot variants of one mailbox
  (`me+1@gmail.com`) make separate community accounts, bounded by the
  per-network (IPv6 by /64) and site-wide caps; someone filling the
  site-wide cap blocks new community sign-ups for that hour (students are
  never blocked).
- **Revisit when** another school joins (add it to `SCHOOLS`; the brand check
  pattern names the schools), or relay volume makes per-message review
  impractical.

## Accepted: `@vercel/oidc` 3.x → `@vercel/cli-config` 0.3.1 → bundled zod 4.1.11

Recorded 17 Nov 2026.

- **Advisory:** [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)
  (CVE-2023-54404, high). zod up to 4.6.5 keeps one issue per failing element
  of an array, so a large array can exhaust memory. `npm audit` reports it
  as `@vercel/blob`, `@vercel/oidc` and `@vercel/cli-config` (high).
- **Where it comes from:** `@vercel/blob` 2.9.0 depends on `@vercel/oidc`
  `^3.6.1`, which pins `@vercel/cli-config` 0.3.1. That package is a single
  bundle with zod 4.1.11 compiled into `dist/index.js`, so an npm `overrides`
  entry for its zod changes the dependency tree (and quiets `npm audit`) but
  not the code that runs. We tried that and dropped it.
- **Why it is unreachable:** every server-side Blob call passes an explicit
  read-write token (`BLOB_MEDIA_READ_WRITE_TOKEN` or
  `BLOB_UPLOADS_READ_WRITE_TOKEN`): `put`, `head`, `get`, `list` and `del` in
  `src/server/storage/index.ts`, and `handleUpload` in
  `src/app/api/upload/route.ts`. With a token, `@vercel/blob` never calls
  `getVercelOidcToken()`; the oidc modules that load `@vercel/cli-config`
  (`token.js`, `token-util.js`) are imported only inside that call, so
  `cli-config` never loads in production. Even if it did, the only thing its
  zod parses is the local Vercel CLI's auth file, after finding
  `.vercel/project.json`; no request data reaches it. The browser's
  `upload()` (`PhotoManager.tsx`) uses a client token minted by
  `/api/upload` and has no OIDC path.
- **Held by:** `src/server/storage/blob-token.test.ts`, which fails if any
  other file under `src/` imports `@vercel/blob`, or if a server Blob call
  lacks a `token`.
- **Revisit when:** `@vercel/blob` depends on `@vercel/oidc` 4.x (which
  brings `cli-config` 0.4.0 with zod 4.6.7; then this entry goes), or we ever
  switch Blob to OIDC auth (drop the read-write tokens), which would make
  this path live.

## Not deployed: dev-only tooling

`drizzle-kit` (its `@esbuild-kit` loader pulls in esbuild 0.18), typescript-eslint,
glob/minimatch, fast-uri and react-email have moderate advisories. None of them
is in the deployed bundle; drizzle-kit runs only from a developer's machine for
`db:generate`/`db:migrate`. drizzle-kit 0.31.11 is the latest, so there is no
clean bump yet. Revisit when drizzle-kit drops `@esbuild-kit`.
