---
name: verify-sweatbuddies
description: Verify changed SweatBuddies web, curation, host and Passport journeys before review or after a release. Use for code or behaviour checks, including signed-out access and mobile layout. Skip for brainstorming or documentation alone.
---

# Verify SweatBuddies

Identify the build under test. Distinguish a local change from a deployed version. Check the requested outcome, an edge case and a regression outside the changed area.

## Code and data

Use Node 24 and run web app commands from `apps/web`. For a fresh checkout, install dependencies with `npm ci` in that directory. Run relevant Vitest cases first. Before release, run `npm run test:run -- --maxWorkers=3`, `npm run lint`, `node_modules/.bin/tsc --noEmit --incremental false` and `npm run build`. Check the current package scripts if they have changed. Use a disposable database for tests and migration rehearsals. Verify the effective database target before any writes.

## Browser checks

From the repository root, run the bundled browser check against the requested build. It uses Playwright from `apps/web`. If the matching Chromium binary is missing, run `apps/web/node_modules/.bin/playwright install --only-shell chromium` from the repository root. Set `SB_CHROMIUM_PATH` when using a compatible installed browser binary. Run this against the local server for changes under development, using its actual port.

```sh
node .agents/skills/verify-sweatbuddies/scripts/check-public.cjs http://127.0.0.1:3000
```

For an explicit production check use `--live` in place of the local address. An optional second argument names a parent folder for screenshots. Use a temporary folder outside the checkout.

The check covers service health, private queue access, home, weekly schedule, host creation entry, both Passport sign-in screens and the admin login redirect. Inspect screenshots for the affected pages. The script checks signed-out page loads. It cannot prove that an authenticated operation works.

## Changed journeys

- **Curation.** With local sample sessions, compare a draft with the public listing. Save privately. Verify the original stays visible. Check that conflicting times block approval. Approve a corrected session, confirm sibling drafts and organiser trust stay unchanged, then reopen it. Check a stale edit and a repeated import.
- **Hosting or booking.** Use isolated accounts and test services. Follow the invitation through the changed step. Check a repeat submission and the recipient view.
- **Passport.** Use fictional host and attendee records. Verify totals, overlap handling and the audience for each link and exported card. Check sweatbuddies.co branding on both cards.

Report the target, tested behaviour, failures and unverified areas. Separate an issue with the check from an issue with the site. Verification does not publish events, trigger live jobs, send messages, merge code or release changes.
