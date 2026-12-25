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

// Even a failed build can have applied a migration. Inspect the attempts
// since the live release and preserve their migrations in the next snapshot.
function checkBuilds(live, head, target = null) {
  if (!live.project) throw new Error('Cannot identify the production project.')
  const endpoint =
    '/v6/deployments?target=production&limit=100&projectId=' + encodeURIComponent(live.project)
  const deployments = []
  let cursor = null
  do {
    const page = vercelRead(endpoint + (cursor ? '&until=' + cursor : ''))
    deployments.push(...page.deployments)
    if (page.deployments.some((build) => build.uid === live.id)) break
    const next = page.pagination?.next
    if (!Number.isSafeInteger(next) || next <= 0 || (cursor && next >= cursor)) {
      throw new Error('Cannot establish the production build history.')
    }
    cursor = next
  } while (cursor)
  if (target && (deployments[0]?.uid !== target.id || deployments[0]?.state !== 'READY')) {
    throw new Error('A newer production build exists. Check the schema and restage.')
  }
  if (deployments.some((d) => !['READY', 'ERROR', 'CANCELED'].includes(d.state))) {
    throw new Error('An earlier production build is still running. Wait for it to finish.')
  }
  const index = deployments.findIndex((d) => d.uid === live.id)
  if (index < 0) throw new Error('Cannot establish the production build history.')
  // An explicit operator confirmation applies only to named failed attempts.
  // Never exempt the running version or any build that reached readiness.
  const rolledBack = new Set((process.env.SB_CONFIRMED_ROLLBACKS || '').split(',').filter(Boolean))
  const versions = new Set([live.sha])
  for (const build of deployments.slice(0, index)) {
    if (build.uid === target?.id) continue
    if (['ERROR', 'CANCELED'].includes(build.state) && rolledBack.has(build.uid)) {
      console.log('Using confirmed migration rollback for failed build', build.uid)
      continue
    }
    const sha = build.meta?.gitCommitSha || build.meta?.githubCommitSha || build.gitSource?.sha
    if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('An earlier build has no known source commit.')
    versions.add(sha)
  }
  for (const sha of versions) {
    if (
      sha !== head &&
      git(
        'diff',
        '--no-renames',
        '--name-only',
        '--diff-filter=DMT',
        sha,
        head,
        '--',
        'apps/web/prisma/migrations',
      )
    ) {
      throw new Error(
        'This release removes or edits a potentially applied migration. Reconcile the schema first.',
      )
    }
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
    checkBuilds(live, target.sha, target)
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
    checkBuilds(live, target.sha, target)
    assertPrimary(live)
    return vercel(root, 'promote', target.id, '--json')
  }
  if (action === 'alias') return updateAliases(live, target)

  // Build from the reviewed Git objects, even if the original checkout changes later.
  const build = withSnapshot(head, (source) => {
    checkBuilds(live, head)
    // Retire the previous build before any new production side effect, even on failure.
    rmSync(stagingRecord(), { force: true })
    if (destination) push(head, destination)
    // Both vercel.json build commands already migrate production. A separate
    // local migration would be invisible to other machines checking the latest build.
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
  checkBuilds(live, head, ready)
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
