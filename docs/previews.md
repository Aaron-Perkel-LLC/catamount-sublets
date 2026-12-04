# Preview deployments: each on its own copy of production

Every preview deployment gets its own Neon branch, copied from production's
`main` by Neon's Vercel integration. What you add or change on a preview stays
on that copy. A new pull request starts again from production as it is that
day, and the copy is deleted after its git branch is merged or deleted.

A copy of production holds real people's addresses and real photo URLs, so a
preview is fenced in by code, from the environment alone
(`isPreviewDeployment()` in `src/env.ts`: on Vercel and not Production). No
setting, database row or key turns any of it off.

| What | On a preview |
|---|---|
| Mail to the admin's own address (`NEXT_PUBLIC_ADMIN_EMAILS`) | sent as written, so the admin can sign in |
| A sign-in code, a relayed message, a note to one person, for anyone else | sent **to the admin instead**, subject `[Preview, for <address>] …` |
| Group email, weekly digest, "still available?", welcome | **held**: reported as sent so the flow can be checked, nothing leaves (`mail.preview_held` in the log) |
| Crons (`/api/cron/*`) | answer `{acted: false, reason: "not_production"}`; Vercel only schedules crons for Production anyway |
| The mail provider's webhook | 404, whatever secret is set |
| Photos | new files go under `preview/` in the public store; a preview can delete only those, never a production file |
| Migrations | the build applies the pending ones to the preview's own branch, then builds (`scripts/vercel-build.ts`) |

Because every code goes to the admin, the admin can sign in to a preview as
any account (type that account's address, read the code from the admin
inbox), and nobody else can sign in to a preview at all.

The build refuses to migrate, and fails, when it cannot prove the database is
not production's: no `PRODUCTION_DATABASE_HOST`, no database variables, or a
database whose Neon endpoint is production's (`src/lib/preview-db.ts`).
Production builds never migrate; production's migrations stay a step done by
hand behind a restore branch.

## What to know

- **One copy per git branch, not per push.** The Neon branch is named
  `preview/<git-branch>` and is kept across pushes, so test data survives a
  new commit. To start over from production: Neon Console → Branches → the
  `preview/…` branch → **Reset from parent** (or delete it; the next push
  makes a new one).
- **Use git pushes.** A CLI deploy (`vercel deploy --target=preview`) may get
  no branch from the integration, and then its build fails on purpose.
- **Neon limits branches per project by plan** (the project is on Launch).
  `main`, `dev`, `rehearsal` and every `pre-…` restore branch count. If the
  limit is reached the next preview gets no branch and its build fails.
  Delete restore branches once they are no longer needed, and `rehearsal`
  once this is working.
- **A migration that is merged must still be applied to `main` by hand**
  before or with the merge, as before. Previews made after that start from
  the migrated copy.
- **A preview's files stay in the public store** under `preview/` after its
  branch is gone. They are small and unlisted; the admin's orphan sweep on any
  later preview lists them.
- Preview URLs are public (Deployment Protection is off for Preview). A
  signed-out visitor to one sees what a signed-out visitor to the site sees.

## One-time setup (done 4 Dec 2026)

Recorded so it can be repeated or undone.

1. **Vercel → Settings → Environment Variables**: `PRODUCTION_DATABASE_HOST`,
   type Config, **Preview only**. The value is the name of `main`'s compute in
   Neon (Branches → `main` → Computes, `ep-…`); the full host works too. Not a
   secret, but keep it out of the repo.
2. **Neon → Settings → Branches**: `main` is the default branch. Previews are
   always copied from the default branch.
3. **Vercel**: delete the hand-set `DATABASE_URL` and `DATABASE_URL_UNPOOLED`
   for Preview **and** Production. The integration refuses to connect while
   either exists ("Failed to set env vars"). The running site keeps the
   values it was built with, so nothing goes down; do not deploy Production
   between this step and the next.
4. **vercel.com/marketplace/neon → Install → Link Existing Neon Account →
   Continue.** Team, **Specific Projects**, this project, **Connect Account**
   (opens a Neon popup). In the popup: this Neon project, Production branch
   `main`, the app's database and role, **Create a branch for your
   development environment** off, **Automatically delete obsolete Neon
   branches** on, **Connect**.
5. **Vercel**: `DATABASE_URL` and `DATABASE_URL_UNPOOLED` now exist for
   Production, written by the integration, pointing at `main`. Preview has no
   database variables of its own: each preview deployment is given its
   branch's at deploy time.
6. Push to an open pull request. In Neon a branch `preview/<git-branch>`
   appears, and the Vercel build log shows
   `[build] Preview: applying pending migrations…`.

To undo: remove the integration in Neon and Vercel, then set `DATABASE_URL`
and `DATABASE_URL_UNPOOLED` by hand again: Production's from `main`'s
connection strings in Neon (pooled and direct), Preview's from whichever
branch previews should share.
