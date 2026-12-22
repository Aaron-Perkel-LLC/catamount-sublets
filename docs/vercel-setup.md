# External setup — every step that touches an account or the internet

> The site was renamed on 2 January 2027; this file names the current domain. The Vercel project (`catamount-sublets`) and the Neon project and database (`catamount_sublets`) keep their original names, and the former domain stays attached to the project so its pages redirect and one-click unsubscribes in old mail keep working (`FORMER_DOMAINS`).

Each item below is an external action and is done only on Aaron's go-ahead.
The plan is **Vercel Hobby** (decided 8 October 2026): no WAF, no password
Deployment Protection, no paid add-ons. What that changes is in §8.

## 1. Vercel project (Hobby)

- `vercel project create catamount-sublets`, then `vercel link --project catamount-sublets --yes --scope <team>` in this repo. A project made from the CLI has Framework Preset **Other**, which deploys a Next.js build with no routes (every path 404s); set it with `vercel api /v9/projects/<id> -X PATCH -F framework=nextjs`. Node 24 comes from `engines` in `package.json`.
- Deployment Protection: **off for Preview** (`vercel project protection disable --sso`), so testers can open a preview URL without a Vercel account. There is no password protection on Hobby; the app's own launch gate kept Production at "Opening soon" until the site opened on 9 Oct 2026, and was removed on 11 Oct 2026.
- Environment variables (`vercel env add NAME production|preview`): see `.env.example`. `APP_SECRET`, `BETTER_AUTH_SECRET`, `CRON_SECRET` from `openssl rand -base64 32`, different per environment. `SURVEY_SECRET` (the name is historical: it signs the answer links in the "still available?" email and the digest's and group email's unsubscribe links) is separate from `APP_SECRET`; it is set for Production only, and a preview shows the invalid-link page for every such link unless given its own. `APP_URL=https://burlingtonsublets.com` for Production only; previews fall back to their own URL. Production's `DATABASE_URL` points at Neon `main`; each preview gets its own copy of `main` from Neon's Vercel integration, and never mails anyone but the admin (`docs/previews.md`, set up 4 Dec 2026; the integration now writes Production's pair too). `PRODUCTION_DATABASE_HOST` (Preview only) is production's Neon host, so a preview build can refuse production's database.
- Rate limiting is in the app (`src/server/rate-limit.ts`, Postgres-backed): sign-in codes per address and per IP, verification attempts per address and per IP, listing creation per person; plus better-auth's own per-IP counters as a backstop. There is no firewall rule to configure.
- Deploying from the CLI: always `vercel deploy --target=preview`. A bare `vercel deploy` from this repo targets **production** (the CLI maps the `main` branch to it), and a production build refuses to start without `RESEND_API_KEY`.
- Domains: `vercel domains add burlingtonsublets.com` and `www.burlingtonsublets.com` (www → apex redirect). Note the A and CNAME values the domain card shows.

## 2. DNS (your registrar) — do not touch the apex MX/TXT or `sig1._domainkey`

| Type | Name | Value |
|---|---|---|
| A | `@` | the IP on the Vercel domain card (usually `76.76.21.21`) |
| CNAME | `www` | the target on the Vercel domain card |
| TXT | `resend._domainkey` | `p=…` (from Resend) |
| CNAME | `send` | the `…forge.rmta.net` host Resend shows (the bounce/return-path host) |
| CNAME | `rsend` | the `…forge.rmta.net` host Resend shows |
| TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:dmarc@burlingtonsublets.com` |

Done 8 October 2026, all DNS-only at Cloudflare. Resend is verified on the
**root** domain, not a `mail.` subdomain: the return path is a CNAME, so the
apex SPF stays iCloud's, and the `_dmarc` record at `p=none` now also covers
iCloud's outbound mail, which is harmless at `p=none`; move it to `quarantine`
only after a clean week of reports for both senders. Confirm with
`dig +short burlingtonsublets.com A`, `dig +short MX burlingtonsublets.com` (still iCloud) and
`dig +short TXT resend._domainkey.burlingtonsublets.com`.

## 3. Neon (direct account, `neonctl`)

- `neonctl projects create --name catamount-sublets --region-id aws-us-east-1` (same region as Vercel's default `iad1`), Postgres 17, database `catamount_sublets`.
- Branches: `main` (production, empty until cutover day), `rehearsal` (migration rehearsal #1, what the preview deploy reads), `dev` (local work). Local `.env.local` points at `dev`, never `main`.
- Schema: `npm run db:migrate` against each branch's direct (unpooled) connection string. A production build does not run migrations; a preview build applies the pending ones to its own branch (`scripts/vercel-build.ts`, `docs/previews.md`).
- Free plan: 0.5 GB storage, 100 compute-hours a month with scale-to-zero, point-in-time restore window of 6 hours (the cutover rollback is the Neon branch taken before `--apply`, not PITR).

## 4. Vercel Blob — two stores

- `vercel blob create-store uploads --access private --yes` → token `BLOB_UPLOADS_READ_WRITE_TOKEN` (raw client uploads).
- `vercel blob create-store media --access public --yes` → token `BLOB_MEDIA_READ_WRITE_TOKEN` (processed images only).
- Both connect to Production, Preview and Development. **Hobby caps: see §8.**

## 5. Resend (paid plan for the launch month)

- Domain `burlingtonsublets.com` (root), verified 8 October. Sender `Burlington Sublets <login@burlingtonsublets.com>` for codes, `notices@` for admin notices and access requests, `Aaron at Burlington Sublets <aaron@burlingtonsublets.com>` for the welcome and an email the admin writes to one person (one to a group goes from `updates.`, see 5a and 6), `Reply-To: aaron@burlingtonsublets.com` on every message (`SITE.mailFrom` / `SITE.mailFromNotices` / `SITE.mailFromPersonal` / `SITE.mailReplyTo`).
- API key with "sending access" only, scoped to the domain; set as `RESEND_API_KEY` for Production and Preview (done 8 October). `.env.local` only if you want real mail locally; otherwise codes print to the console.
- Webhooks → `https://burlingtonsublets.com/api/resend/webhook` for `email.bounced` and `email.complained` (create the endpoint once the handler exists).
- Upgrade before cutover (removes the 100/day cap).

### 5a. The digest's sending subdomain (`SITE.mailDigestDomain`, not set up yet; Aaron's)

The weekly saved-search digest sends from `digest@updates.burlingtonsublets.com` (`SITE.mailFromDigest`), a separate Resend domain, so bulk-mail complaints build reputation on `updates.` and never on the root domain that sign-in codes use. Reply-To stays `aaron@`.

1. Resend → Domains → **Add domain** `updates.burlingtonsublets.com`, region **us-east-1** (the root domain's region). Leave **click tracking and open tracking off** (click tracking rewrites every link through a redirect, which Microsoft 365 treats like a link shortener; open tracking adds a pixel image).
2. Resend then shows the records. Add them in Cloudflare exactly as shown, **DNS only (grey cloud)**. They should have the same shape as the root domain's records today (checked 16 Nov 2026 with `dig`):

   | Type | Name (in the `burlingtonsublets.com` zone) | Value | Notes |
   |---|---|---|---|
   | TXT | `resend._domainkey.updates` | `p=MIGf…` | DKIM. The key is new for this domain: copy it from Resend, don't reuse the root's |
   | CNAME | `send.updates` | `send.forge.rmta.net` (as Resend shows it) | Return path: carries the SPF and bounce MX, so SPF aligns with the From domain |
   | CNAME | `rsend.updates` | `rsend.forge.rmta.net` (as Resend shows it) | Second return path, as on the root |

   If Resend instead shows the older MX + TXT pair for `send.updates` (`MX 10 feedback-smtp.us-east-1.amazonses.com`, `TXT "v=spf1 include:amazonses.com ~all"`), add those. Use whatever the dashboard lists for this domain.
3. **DMARC**: nothing new is required. The root's `_dmarc` (`v=DMARC1; p=none;`) covers `updates.` because there is no `sp=`. Once a few weekly sends have passed cleanly, tightening the root to `p=quarantine` (or adding `_dmarc.updates` with `p=quarantine`) is what Microsoft 365 rewards. That is a separate decision.
4. Nothing at `updates` itself (no MX, no A): replies go to Reply-To, and the return-path records handle bounces.
5. Press **Verify** in Resend. Create a second sending-only API key scoped to `updates.burlingtonsublets.com` and set it as `RESEND_DIGEST_API_KEY` (Production, plus Preview if you want to send a test from a preview). `sendMail` uses it for the digest and the admin's group email; the message relay has its own subdomain and key (5b); everything else keeps the root-scoped `RESEND_API_KEY`. Admin → Digest refuses to turn on while it is missing.
6. Then, in order: set `MAILING_ADDRESS` (the footer's postal address; an env var because the repo is public, read only in `src/server/digest-config.ts`, which is `server-only`) for the same environments and redeploy, Admin → **Digest** → pick an account → **Send a test to me** and check where it lands at a `uvm.edu` inbox, then **Turn on**.

### 5b. The message relay's sending subdomain (`SITE.mailMessagesDomain`; Aaron's)

Messages people send a poster through the site go from `relay@messages.burlingtonsublets.com` (`SITE.mailFromMessages`), a third Resend domain, so a complaint about a group email or the digest can't keep a seeker's message out of a poster's inbox, and the other way around. Reply-To is the sender.

1. Resend → Domains → **Add domain** `messages.burlingtonsublets.com`, region **us-east-1**, click and open tracking **off**.
2. Add the records Resend shows in Cloudflare, **DNS only (grey cloud)**. Same shape as 5a with `messages` in place of `updates`: a TXT at `resend._domainkey.messages` (the DKIM key, new for this domain) and the return-path records at `send.messages` (and `rsend.messages` if listed).
3. **DMARC**: nothing new. The root's `_dmarc` covers the subdomain, and both DKIM (`d=messages.…`) and the return path are under it, so relaxed alignment passes.
4. Press **Verify**. Create a sending-only API key scoped to `messages.burlingtonsublets.com` and set it as `RESEND_MESSAGES_API_KEY` for Production (and Preview, to test from one: a preview sends a relayed message to the admin only, `docs/previews.md`). Redeploy.
5. While the key is missing the relay's form says messaging is unavailable (`relayBlockers()`); it never falls back to another key. Check: message your own listing from a second account and read the headers (`dkim=pass header.d=messages.…`, `dmarc=pass`).

### 5c. The bounce webhook (Aaron's)

Resend tells the site when mail to an address stops arriving: a hard bounce (a graduate's school mailbox closes), a send it suppressed, or a spam report. `/api/email/webhook` (src/server/services/mail-events.ts) records the address; a listing whose poster is reached there (their contact email, or the account's) comes off the board until it works again, and the admin gets a notice. A spam report marks that account Stop email. One webhook covers every sending domain.

1. Resend → **Webhooks** → **Add endpoint**: URL `https://burlingtonsublets.com/api/email/webhook`, events **email.bounced**, **email.complained** and **email.suppressed** (nothing else; other events are acknowledged and ignored).
2. Open the new webhook and copy its **Signing secret** (starts `whsec_`). Set it in Vercel as `RESEND_WEBHOOK_SECRET` for **Production** only (previews never get events: the webhook points at production, and a preview answers 404 to it regardless). Redeploy.
3. Check: Resend's webhook page lists each delivery and its response. Until the secret is set the route answers 503 and Resend retries for about a day, so set the variable before adding the endpoint, or expect a few failed deliveries in that list.
4. Undoing it for an address: the person signs in (a code reached them), or Admin → the person → Email → **Clear**. If Resend suppressed the address, remove it under Resend → **Suppressions** too, or the next mail is suppressed again.

## 6. Vercel Cron

`vercel.json`: `/api/cron/sweep` once a day at 09:20 UTC, authenticated by `CRON_SECRET`. Hobby allowed daily schedules only, with up to an hour of jitter; both were fine for a sweep.

`/api/cron/digest` every hour on the hour (needs Pro, which the project has been on since 12 Oct). Vercel runs in UTC, so the route itself decides: it acts only on the digest morning (`DIGEST.weekday`, `DIGEST.hour` Eastern, then `DIGEST.catchUpHours` catch-up hours) and only while Admin → Digest is on and nothing blocks it (`MAILING_ADDRESS`, `RESEND_DIGEST_API_KEY` and `SURVEY_SECRET` set). Every other firing returns `{acted: false}` at once, before opening the database, so it doesn't wake the suspended Neon compute (scale to zero has been on for `main` since 16 Dec 2026); only the digest morning's runs are recorded in Admin → System. The full send runs only where `VERCEL_ENV` is `production`: a preview (or a laptop with a live key) answers `{reason: "not_production"}` and logs `digest.not_production`, whatever its database and switch say, so a preview can only send **Send a test to me** (to the signed-in admin; it also needs `SURVEY_SECRET` and `RESEND_DIGEST_API_KEY` set for Preview). A blocked run during the digest hour logs `digest.blocked` with the missing variable names.

`/api/cron/email` every three hours at half past (hourly until Dec 2026, when each run woke the suspended Neon compute for five minutes to find nothing sending): it finishes an email of the admin's that was cut off mid-send or has a recipient waiting for another try, and returns at once when nothing is sending. The admin's group email goes out from `SITE.mailFromGroup` on the `updates.` subdomain with `RESEND_DIGEST_API_KEY` (the key is scoped to the domain, so the new address needs no DNS and no new key) and needs `MAILING_ADDRESS` wherever it is to be sent or checked, Preview included.

## 7. Silk (legacy) — only at cutover prep, on explicit go-ahead

Deployed 8 October: legacy `main` carries the prep commits (root `.htaccess` `.sql` refusal, move-notice fixes, Instagram handle, the freeze rule commented out, the shim). Nothing else on Silk changes until cutover day.

Pulling on Silk, where `app/.htaccess` always carries a local change (the managed access block):

```bash
cp app/.htaccess <backup folder>/pre-pull-$(date -u +%Y%m%dT%H%M%SZ)
git stash && git pull --ff-only && git stash pop
git diff app/.htaccess                      # only the managed block may differ
curl -sI https://sublet.aperkel.w3.uvm.edu/app/ | grep -i location   # idp.uvm.edu
```

## 8. Hobby limits, checked against this app (8 October 2026)

| Resource | Hobby allowance | This app | Verdict |
|---|---|---|---|
| Function duration | 300 s default and maximum (Fluid) | photo processing ≤ 60 s, share cards < 5 s, migration and welcome mail run on Aaron's Mac | fine |
| Function memory | 2 GB | a 30 MB JPEG decodes to ~140 MB in sharp | fine |
| Request body | 4.5 MB | photos go browser → Blob by client upload; the function only mints the token | fine |
| Cron | daily only, ±59 min jitter | one daily sweep | fine |
| Blob storage | **1 GB** | nothing full-size is stored (8 Oct): three files per photo, ~300 KB; 196 migrated photos ≈ 60 MB; a semester adds ~60 MB; archiving deletes | fine |
| Blob advanced ops (put, copy, list, store create) | **2,000 / month** | the rehearsal wrote 784 files; the cutover sync `head()`s first and reuses them (0 writes); a new photo costs 4 (raw upload + 3 files) | ~300 new photos in the cutover month; a semester posts ~200 |
| Blob simple ops (cache-miss reads, `head`) | 10,000 / month | files are immutable, cached a year; the sync and `--verify` do ~600 `head`s each | fine |
| Blob data transfer | **10 GB / month** | Browse loads ≤ 43 thumbnails (~2 MB a fresh visitor), a listing view ~150 KB per photo | ~3 GB in a busy month; a viral week could exceed it |
| Over any Blob cap | Blob is **blocked for 30 days**, no overage billing | photos stop loading site-wide | the one real risk on Hobby; see below |
| Fast data transfer / edge requests | 100 GB, 1 M a month | small HTML pages, no CDN scripts | fine |
| Deployments | 100 / day, 1 concurrent build | — | fine |
| Logs | 1 hour retention | structured logs are for live debugging only | acceptable |
| Git | personal GitHub repos only | the repo is personal | fine |
| Terms | non-commercial use | a free student notice board with no revenue | fine |

**The Blob risk.** Three monthly caps (2,000 writes, 10 GB served, 1 GB stored)
block the store for 30 days when exceeded, which would take every photo off
the site. Decided 8 October: stay on Vercel Blob, store no originals, and
watch the Images tab's readout (stored bytes and an estimate of the month's
writes from the database; transfer is only on Vercel's Blob usage page). The
fallback if a cap is ever approached is Cloudflare R2 for the public `media`
store (free tier: 10 GB storage, 10 M reads a month, no egress charge): a new
driver in `src/server/storage/index.ts` and a CSP host change, about half a
day. Not built.
