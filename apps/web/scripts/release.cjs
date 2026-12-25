const { execFileSync } = require('node:child_process')
const path = require('node:path')
const { mkdirSync, rmdirSync, writeFileSync, rmSync } = require('node:fs')
const {
  verify,
  stagingRecord,
  withSnapshot,
  git,
  deployment,
  domain,
  vercelRead,
  scope,
  root,
} = require('./review-release.cjs')

function vercel(cwd, ...args) {
  const output = execFileSync('npx', ['--yes', 'vercel@69.2.0', ...args, '--scope', scope], {
    cwd,
    stdio: ['inherit', 'pipe', 'inherit'],
    encoding: 'utf8',
  })
  process.stdout.write(output)
  return output
}

function pushDestination() {
  const branch = git('symbolic-ref', '--short', 'HEAD')
  const upstream = git('rev-parse', '--symbolic-full-name', '@{upstream}')
  if (upstream !== 'refs/remotes/origin/' + branch) {
    throw new Error('Expected a matching branch on origin for the push-and-deploy command.')
  }
  return { branch, upstream, url: git('remote', 'get-url', '--push', 'origin') }
}

function push(head, expected) {
  const current = pushDestination()
  if (
    current.branch !== expected.branch ||
    current.upstream !== expected.upstream ||
    current.url !== expected.url ||
    git('rev-parse', 'HEAD') !== head
  ) {
    throw new Error('The push destination or reviewed commit changed.')
  }
  git('push', 'origin', head + ':refs/heads/' + expected.branch)
}

function assertPrimary(expected) {
  const current = deployment(domain)
  if (current.id !== expected.id || current.sha !== expected.sha) {
    throw new Error('The live deployment changed. Stopping domain updates.')
  }
}

// Production builds apply their migrations before readiness. Any later build,
// including a failed one, may already have changed the schema.
function assertLatest(target) {
  if (!target.project) throw new Error('Cannot identify the production project.')
  const { deployments } = vercelRead(
    '/v6/deployments?target=production&limit=1&projectId=' + encodeURIComponent(target.project),
  )
  if (deployments?.[0]?.uid !== target.id || deployments[0].state !== 'READY') {
    throw new Error(
      'A different production build may have run migrations. Verify the schema and restage.',
    )
  }
}

function updateAliases(live, target) {
  // Query the target once. A missing or legacy secondary domain can still be assigned.
  const { aliases } = vercelRead('/v2/deployments/' + target.id + '/aliases')
  if (!Array.isArray(aliases) || aliases.some((row) => typeof row?.alias !== 'string')) {
    throw new Error('Could not verify domain assignments.')
  }
  const attached = new Set(aliases.map((row) => row.alias))
  // A retry may repair secondary domains only. Never switch the primary back.
  if (live.id !== target.id) {
    assertLatest(target)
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
  const destination = action === 'push' ? pushDestination() : null
  const rebuild = process.argv.includes('--rebuild')
  const { head, live, target } = verify({
    rebuild,
    checkTarget: action === 'promote' || action === 'alias',
    repair: action === 'alias',
  })

  if (action === 'promote') {
    assertLatest(target)
    assertPrimary(live)
    return vercel(root, 'promote', target.id, '--json')
  }
  if (action === 'alias') return updateAliases(live, target)

  // Build from the reviewed Git objects, even if the original checkout changes later.
  const build = withSnapshot(head, (source) => {
    const stage = action === 'stage'
    const web = path.join(source, 'apps/web')
    // Retire the previous build before any new production side effect, even on failure.
    rmSync(stagingRecord(), { force: true })
    if (destination) push(head, destination)
    if (!stage) {
      assertPrimary(live)
      // Run the committed migration helper and schema using the installed Prisma CLI.
      execFileSync(process.execPath, ['scripts/migrate-production.cjs'], {
        cwd: web,
        env: { ...process.env, NODE_PATH: path.join(root, 'apps/web/node_modules') },
        stdio: 'inherit',
      })
    }
    assertPrimary(live)
    return vercel(
      source,
      'deploy',
      '--project',
      'sweatbuddy',
      '--prod',
      '--meta',
      'gitCommitSha=' + head,
      '--meta',
      'sweatbuddiesReviewBase=' + live.id,
      '--skip-domain',
      '--json',
      ...(rebuild ? ['--force'] : []),
    )
  })
  const { id } = JSON.parse(build).deployment
  if (!/^dpl_[a-zA-Z0-9]+$/.test(id)) throw new Error('Missing deployment identifier.')
  vercel(root, 'deploy', 'wait', id, '--json')
  const ready = deployment(id)
  if (ready.id !== id || ready.sha !== head || ready.base !== live.id) {
    throw new Error('The built deployment does not match this review.')
  }
  assertLatest(ready)
  assertPrimary(live)
  writeFileSync(stagingRecord(), JSON.stringify({ id, sha: head, base: live.id }), {
    mode: 0o600,
    flag: 'wx',
  })
  if (action !== 'stage') vercel(root, 'promote', id, '--json')
}

try {
  // All local worktrees share the same lock, including while a build is running.
  const lock = path.resolve(root, git('rev-parse', '--git-common-dir'), 'sweatbuddies-release.lock')
  mkdirSync(lock)
  try {
    main(process.argv[2])
  } finally {
    rmdirSync(lock)
  }
} catch (error) {
  console.error('Release stopped.', error.message)
  process.exitCode = 1
}
