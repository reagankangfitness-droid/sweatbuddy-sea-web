# Deployment configuration

The production Vercel project is **sweatbuddy** in
`reagankangfitness-droids-projects`. Its public origin is
`https://www.sweatbuddies.co`.

See the [repository deployment guide](../../DEPLOYMENT.md) for validation,
migrations, Stripe webhook subscriptions, scheduled operations, and rollout
verification.

From this directory, verify `.vercel/project.json` identifies `sweatbuddy` before
publishing. The existing production script links the expected project explicitly:

```bash
npm run deploy:prod
```

That command publishes production and requires a clean committed working tree and
production database credentials in the process environment. The Vercel build also
applies pending production migrations before building the new application.

Keep this directory's `vercel.json` cron entries aligned with the repository-root
configuration. Check the live health endpoint and protected routes after release.
