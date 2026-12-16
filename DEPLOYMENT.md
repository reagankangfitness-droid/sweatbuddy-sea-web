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

Commit the validated changes before using the deployment scripts. `ensure:clean`
refuses to deploy a dirty working tree.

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
