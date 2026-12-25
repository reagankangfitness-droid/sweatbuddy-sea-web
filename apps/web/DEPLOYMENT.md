# Deployment configuration

The production Vercel project is **sweatbuddy** in
`reagankangfitness-droids-projects`. Its public origin is
`https://www.sweatbuddies.co`.

See the [repository deployment guide](../../DEPLOYMENT.md) for validation,
migrations, Stripe webhook subscriptions, scheduled operations, and rollout
verification.

Run `npm run review:release` here for an independent check without publishing.
For an approved deployment, follow the staged release and verification steps
in the repository guide. Use `npm run deploy:stage` and then, after checking
the staged site, `npm run deploy:promote` with its exact deployment URL in
`VERCEL_DEPLOYMENT_URL`. Staging can apply production migrations.

The existing direct `npm run deploy:prod` command targets the production project,
waits for a successful build and promotes it automatically after verification.
The Vercel production build runs database migrations before building Next.js.
The release machine needs no production database credentials.

Keep this directory's `vercel.json` cron entries aligned with the repository-root
configuration. Check the live health endpoint and protected routes after release.
