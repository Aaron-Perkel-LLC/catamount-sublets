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

## One-time setup (Aaron; about ten minutes)

Do these in order. Nothing here changes what Production serves, but step 3
touches Production's database variables, so check them at the end (step 5).

1. **Vercel → the project → Settings → Environment Variables → Add.**
   Name `PRODUCTION_DATABASE_HOST`, type Config, environment **Preview only**.
   The value is the name of `main`'s compute in Neon (Branches → `main` →
   Computes, `ep-…`); the full host from Production's `DATABASE_URL` works
   too. Not a secret, but keep it out of the repo. (Done 4 Dec 2026.)
2. **Neon Console → the project → Settings → Branches**: confirm `main` is the
   **default** branch. Previews are always copied from the default branch.
3. **Same page in Vercel**: write down the current Preview values of
   `DATABASE_URL` and `DATABASE_URL_UNPOOLED` (the `rehearsal` branch), then
   delete those two **for Preview only**. Leave Production's alone. The
   integration cannot set a variable that already exists.
4. **Neon Console → Integrations → Vercel → Add → Install from Vercel
   Marketplace → Install → Link Existing Neon Account → Continue.**
   - Choose the Vercel team and give it access to this project only.
   - In **Integrate Neon**: this Vercel project; this Neon project; Production
     branch `main`; the same database and role Production uses today.
   - Leave **Create a branch for your development environment** off.
   - Turn **Automatically delete obsolete Neon branches** on.
   - **Connect**, then **Done**.
   - If it says "Failed to set environment variables", it is objecting to
     Production's existing `DATABASE_URL` pair. Copy both values somewhere
     safe first, delete them for Production, press Connect again, and go
     straight to step 5. The running site keeps the values it was built with,
     so nothing goes down in between.
5. **Check Production's variables** in Vercel: `DATABASE_URL` and
   `DATABASE_URL_UNPOOLED` must still point at `main`'s host (the one from
   step 1), pooled and direct. If the integration changed the role or
   password, that takes effect at the next production deploy, so confirm
   before merging anything.
6. **Push any commit to an open pull request.** In Neon a branch
   `preview/<git-branch>` appears; the Vercel build log shows
   `[build] Preview: applying pending migrations…`; the preview shows today's
   production listings. Sign in with the admin address, then try another
   account's address and find its code in the admin inbox.
7. Afterwards, at leisure: delete the `rehearsal` branch and old `pre-…`
   restore branches in Neon to free branch slots.

To undo: remove the integration in Neon, and put the two Preview values from
step 3 back.
