const { execFileSync } = require('node:child_process')
const path = require('node:path')
const {
  verify,
  withSnapshot,
  git,
  deployment,
  domain,
  vercelRead,
  scope,
  root,
} = require('./review-release.cjs')

function vercel(cwd, ...args) {
  execFileSync('npx', ['--yes', 'vercel@69.2.0', ...args, '--scope', scope], {
    cwd,
    stdio: 'inherit',
  })
}

function push(head) {
  const branch = git('symbolic-ref', '--short', 'HEAD')
  const upstream = git('rev-parse', '--symbolic-full-name', '@{upstream}')
  if (upstream !== 'refs/remotes/origin/' + branch) {
    throw new Error('Expected a matching branch on origin for the push-and-deploy command.')
  }
  git('push', 'origin', head + ':refs/heads/' + branch)
}

function updateAliases(live, target) {
  // Query the target once. A missing or legacy secondary domain can still be assigned.
  const { aliases } = vercelRead('/v2/deployments/' + target.id + '/aliases')
  if (!Array.isArray(aliases) || aliases.some((row) => typeof row?.alias !== 'string')) {
    throw new Error('Could not verify domain assignments.')
  }
  const attached = new Set(aliases.map((row) => row.alias))
  function assertPrimary(expected) {
    const current = deployment(domain)
    if (current.id !== expected.id || current.sha !== expected.sha) {
      throw new Error('The live deployment changed. Stopping domain updates.')
    }
  }

  // A retry may repair secondary domains only. Never switch the primary back.
  if (live.id !== target.id) {
    assertPrimary(live)
    vercel(root, 'alias', 'set', target.id, domain)
  }
  for (const host of ['sweatbuddies.co', 'sweatbuddy.vercel.app']) {
    if (attached.has(host)) continue
    assertPrimary(target)
    vercel(root, 'alias', 'set', target.id, host)
  }
  assertPrimary(target)
}

function main(action) {
  if (!['stage', 'promote', 'alias', 'push', 'prod'].includes(action)) {
    throw new Error('Unknown release command.')
  }
  const { head, live, target } = verify({
    checkTarget: action === 'promote' || action === 'alias',
    repair: action === 'alias',
  })

  if (action === 'promote') return vercel(root, 'promote', target.id, '--json')
  if (action === 'alias') return updateAliases(live, target)

  // Build from the reviewed Git objects, even if the original checkout changes later.
  withSnapshot(head, (source) => {
    const stage = action === 'stage'
    const web = path.join(source, 'apps/web')
    if (action === 'push') push(head)
    if (!stage) {
      // Run the committed migration helper and schema using the installed Prisma CLI.
      execFileSync(process.execPath, ['scripts/migrate-production.cjs'], {
        cwd: web,
        env: { ...process.env, NODE_PATH: path.join(root, 'apps/web/node_modules') },
        stdio: 'inherit',
      })
    }
    vercel(
      source,
      'deploy',
      '--project',
      'sweatbuddy',
      '--prod',
      '--meta',
      'gitCommitSha=' + head,
      '--meta',
      'sweatbuddiesReviewBase=' + live.id,
      ...(stage ? ['--skip-domain', '--json'] : []),
    )
  })
}

try {
  main(process.argv[2])
} catch (error) {
  console.error('Release stopped.', error.message)
  process.exitCode = 1
}
