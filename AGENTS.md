# SweatBuddies

Work toward the requested outcome. Start with how a host, attendee or curator will know it worked. If a product decision materially changes who can see, join or pay for an experience, surface it early.

- The Next.js app and its package lock live in `apps/web`. Check the starting branch, outstanding local changes and intended release base. Preserve work outside the request.
- Read the relevant principles in [Product](docs/PRODUCT.md), [Design](docs/DESIGN.md) and [Security](docs/SECURITY.md). Treat new preferences as proposals until confirmed.
- For complex work, split independent tasks and have a separate reviewer challenge risky assumptions. Bring one recommendation and evidence back to the owner.
- For behaviour changes, use `$verify-sweatbuddies` or follow [the verification guide](.agents/skills/verify-sweatbuddies/SKILL.md). Include a visual comparison for visible changes. Explain any untested paths.
- Separate proposing, building and releasing. A request to explore or build leaves production unchanged. When a release is requested, follow the current repository deployment guide in `DEPLOYMENT.md` for the approved scope. Check the exact diff against the running release before promotion.
