# SweatBuddy deployment

The production application is the Next.js app in `apps/web`, hosted on Vercel as
`sweatbuddy` in `reagankangfitness-droids-projects`. Its public origin is
`https://www.sweatbuddies.co`. There is no separate API service to deploy.

Use Node.js 24, a current Vercel CLI with Schedules support, and the committed lockfile.
Both repository-root and app-level
`vercel.json` configurations run Prisma generation, apply production migrations,
and build Next.js with webpack. Keep their cron entries aligned.

## Before release

From `apps/web`, run:

```bash
npm run test:run
npm run lint
npx tsc --noEmit --incremental false
npx prisma validate
npm run build
```

Commit the validated changes and use a clean working tree.

## Independent review

Run `npm run review:release` from `apps/web` for a review alone. It reads the
current production deployment from Vercel and compares its exact Git commit
with the candidate. The release machine needs signed-in Vercel and Codex
CLIs and both commits available locally. Fetch missing history if needed.
A fresh read-only Codex session receives the committed diff with surrounding
code. Shell, file viewing, web search and connected tools are disabled.
The review command excludes database and deployment credentials. Check
static images and fonts visually. Binary source changes stop review.

The release commands run this check automatically. A serious finding,
incomplete result, changed checkout or changed production deployment stops
the command. Fix and commit changes, rerun the relevant tests and try again.
Run `npm run test:release-review` to test the check with isolated fixtures.

For an authorised release, use these commands from `apps/web` in order.

1. `npm run deploy:stage` starts a production build from the repository root
   without moving traffic. This build can apply production database migrations.
2. Wait for readiness. Check the staged URL and the affected journeys before
   moving traffic. Confirm that the scope still matches the approved release.
3. Set `VERCEL_DEPLOYMENT_URL` to the exact generated deployment URL and run
   `npm run deploy:promote`. It checks the staged commit against the clean
   checkout and repeats the review against the current live version. Use the
   same local repository for staging and promotion. The release command saves
   the deployment ID, reviewed commit and previous deployment ID under the
   shared Git directory and checks all three before switching traffic.

Builds use a fresh snapshot of the reviewed commit. The direct deploy
commands also run the check. The push variant needs a matching upstream
branch on origin. Promotion accepts the immutable deployment built against
the current live release. If the primary domain already serves that exact
deployment, rerunning the alias command only repairs outstanding domains.
The latest staged build supersedes earlier ones because production builds can
run migrations. Promotion compares the local record and Vercel's latest
production build. The release also checks for active builds and for migrations
removed or edited since earlier attempts, including failed builds. This is a
history check. Verify actual schema compatibility before schema changes or
after any direct database operation. Use backward-compatible migrations
that keep the live app working while a candidate awaits approval.

If a failed build's migration must be corrected, first verify the actual
schema and Prisma migration history. Only after confirming that the failed
attempt left no applied changes, supply its deployment ID in
`SB_CONFIRMED_ROLLBACKS` for the recovery commands. A comma-separated list
can cover several verified attempts. This never exempts a ready build.
Clear the variable after recovery.
The existing production build command in both Vercel configurations runs
\`npm run db:migrate:deploy\` before Next.js. All standard release paths rely
on that step so every migration attempt has a deployment record. Do not
run a separate database update from the release machine.
Every build waits for readiness without moving traffic. Direct releases then
verify the deployment ID and commit and confirm the previous release is still
live before promotion. Local worktrees share a release lock. Coordinate with
other release machines. If a command is interrupted, check for an active release
before removing an abandoned `sweatbuddies-release.lock` in the shared Git directory.

For an explicitly requested rebuild of the exact live commit, append
`-- --rebuild` to the staging and promotion commands. This allows a configuration
refresh with no code diff. A different commit always requires code review.

Direct Vercel commands and dashboard actions bypass the check. Keep production
changes on the reviewed path. A review never grants release approval.

Production requires the existing database, Stripe, host-session, email, and cron
credentials. Keep credentials in Vercel environment settings or a protected local
environment; never commit them. `NEXT_PUBLIC_APP_URL` must be the canonical HTTPS
origin, and `CRON_SECRET` must protect every scheduled route.

## Event operations migration

Apply `20261215160000_event_operations_reliability` before running the new code.
The migration adds refund lifecycle fields, per-attendee email deliveries, and a
separate ledger for paid checkouts that no longer belong to a reservation. Its
transaction keeps schema changes atomic. Existing saved refund IDs are flagged
for verification with Stripe instead of assumed successful.

The migration does not authorize historical event-cancellation refunds. After
traffic moves to the new release, the host-operations worker reconciles active
reservations under cancelled events, including cancellations accepted by the old
release during deployment. Previously cancelled attendees retain their individual
refund decisions; unpaid holds do not acquire refund requests.

For a manual migration, provide the intended production `DATABASE_URL` or
`DIRECT_URL` in the process environment, then run:

```bash
npm run db:migrate:deploy
```

The helper uses `DIRECT_URL` when supplied and derives the documented direct Neon
endpoint from pooled Neon URLs. Vercel supplies the production environment to its
build automatically.

Existing attendees may receive one recovery reminder during this rollout: old
per-event flags cannot prove which individual emails actually reached the provider.
Subsequent deliveries use per-recipient records, leases, and stable provider keys.

## Stripe webhook subscriptions

Preserve the endpoint at `/api/webhooks/stripe` and its signing secret. Include:

- `checkout.session.completed`
- `checkout.session.expired`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `refund.created`
- `refund.updated`
- `refund.failed`

Keep any other required subscriptions already on the endpoint. Refunds can remain
pending or fail later; a refund ID alone is not proof of completion. The worker
reconciles pending requests, while terminal failures remain visible for explicit
follow-up. Old checkout refunds are stored separately from current reservations.

## Scheduled operations

Both Vercel configurations schedule:

- `/api/cron/host-ops`: every fifteen minutes
- `/api/cron/ingest-events`: daily at 22:00 UTC
- `/api/cron/ingest-telegram`: daily at 22:30 UTC

These use Vercel Schedules path targets with GET and the existing `CRON_SECRET`
authentication. The Hobby plan supports this fifteen-minute cadence with up to
fifteen minutes of timing jitter. The three schedules use at most 3,038 runs in
a 31-day month, below Hobby's 5,000-run allowance for the team. Other project
schedules share that allowance.

The host worker reconciles cancellations/refunds, expires stale holds, promotes
waitlists, and retries cancellation notices and reminders. Holds are also
reconciled during attendee activity, so their expiry does not depend on scheduler
precision. Remove old `crons` entries when enabling the equivalent schedules to
avoid duplicate invocations.

## Release and verification

Use the linked `sweatbuddy` project and the app's existing deployment scripts.
Those commands publish production; building locally does not release the app.
After release, verify `/api/health`, public discovery, an authenticated host route,
unauthenticated access rejection, Stripe signature rejection, and authenticated
host-operations execution. Review pending/failed refund counts and delivery errors.
A code rollback does not reverse refunds or emails already issued by the worker.
