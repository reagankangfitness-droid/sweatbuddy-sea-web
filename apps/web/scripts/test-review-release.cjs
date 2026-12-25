const assert = require('node:assert/strict')
const { execFileSync, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const test = require('node:test')

function run(dir, scenario) {
  const repo = join(dir, 'repo')
  const web = join(repo, 'apps/web')
  const bin = join(dir, 'bin')
  fs.mkdirSync(join(web, 'scripts'), { recursive: true })
  fs.mkdirSync(bin)
  fs.symlinkSync(process.execPath, join(bin, 'node'))
  fs.symlinkSync('/usr/bin/git', join(bin, 'git'))
  const env = { HOME: dir, PATH: bin, TMPDIR: dir, GIT_ALLOW_PROTOCOL: '' }
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' }).trim()
  const commit = (label) => {
    fs.writeFileSync(join(web, 'version.txt'), label)
    git('add', '.')
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', label)
    return git('rev-parse', 'HEAD')
  }
  git('init', '-q')
  for (const file of ['review-release.cjs', 'release.cjs']) {
    fs.copyFileSync(join(__dirname, file), join(web, 'scripts', file))
  }
  const live = commit('live')
  if (scenario === 'binary source')
    fs.writeFileSync(join(web, '.gitattributes'), 'version.txt binary\n')
  if (scenario === 'stage')
    fs.writeFileSync(join(web, '.gitattributes'), 'version.txt export-ignore\n')
  let previous
  if (['lost migration', 'rolled back', 'ready migration'].includes(scenario)) {
    const migrations = join(web, 'prisma/migrations')
    fs.mkdirSync(migrations, { recursive: true })
    fs.writeFileSync(join(migrations, 'migration.sql'), 'test fixture')
    previous = commit('prior attempt')
    fs.unlinkSync(join(migrations, 'migration.sql'))
    git('add', '-u')
  }
  const head = commit('candidate')
  if (scenario === 'branch switched') {
    git('branch', '-M', 'intended')
    git('branch', 'other')
    git('remote', 'add', 'origin', join(dir, 'offline'))
    for (const branch of ['intended', 'other']) {
      git('update-ref', 'refs/remotes/origin/' + branch, live)
      git('branch', '--set-upstream-to=origin/' + branch, branch)
    }
  }
  if (scenario === 'dirty') fs.writeFileSync(join(web, 'untracked.txt'), 'extra')

  if (scenario === 'locked') fs.mkdirSync(join(repo, '.git', 'sweatbuddies-release.lock'))
  const target = 'sweatbuddy-example.vercel.app'
  const deployment = {
    id: 'dpl_example',
    projectId: 'prj_test',
    name: 'sweatbuddy',
    target: 'production',
    readyState: 'READY',
    url: 'sweatbuddy-live.vercel.app',
    meta: {
      gitCommitSha: scenario === 'invalid base' ? 'unknown' : scenario === 'rebuild' ? head : live,
    },
  }
  const staged = {
    ...deployment,
    id: 'dpl_candidate',
    url: target,
    meta: {
      gitCommitSha: scenario === 'wrong target' ? live : head,
      sweatbuddiesReviewBase: scenario === 'stale target' ? 'dpl_old' : 'dpl_example',
    },
  }
  if (scenario === 'conflicting target') staged.gitSource = { sha: live }
  const record = join(repo, '.git', 'sweatbuddies-staged.json')
  if (
    [
      'promote',
      'superseded',
      'switch',
      'valid target',
      'conflicting target',
      'different target',
    ].includes(scenario)
  ) {
    fs.writeFileSync(
      record,
      JSON.stringify({
        id: scenario === 'different target' ? 'dpl_other' : staged.id,
        sha: head,
        base: deployment.id,
      }),
    )
  }
  if (['stage', 'migration failed'].includes(scenario))
    fs.writeFileSync(record, '{"id":"dpl_earlier"}')
  const actions = join(bin, 'actions')
  fs.writeFileSync(actions, '')
  const tool = (name, body) => {
    fs.writeFileSync(
      join(bin, name),
      `#!/usr/bin/env node
      const fs = require('node:fs')
      const scenario = ${JSON.stringify(scenario)}
      const args = process.argv.slice(2)
      ${body}`,
      { mode: 0o755 },
    )
  }
  tool(
    'npx',
    `
    const assert = require('node:assert/strict')
    const deployment = ${JSON.stringify(deployment)}
    const staged = ${JSON.stringify(staged)}
    if (args.includes('api')) {
      if (args.includes('/v6/deployments?target=production&limit=100&projectId=prj_test&until=123')) {
        console.log(JSON.stringify({deployments:[{uid:deployment.id,state:'READY'}]}))
        process.exit(0)
      }
      if (args.includes('/v6/deployments?target=production&limit=100&projectId=prj_test')) {
        const rows = [{uid:deployment.id, state:'READY'}]
        if (scenario === 'running') rows.unshift({uid:'dpl_active', state:'BUILDING'})
        if (['lost migration','rolled back','ready migration'].includes(scenario)) rows.unshift({uid:'dpl_other', state:scenario==='ready migration'?'READY':'ERROR',meta:{gitCommitSha:'${previous}'}})
        if (['promote','switch','superseded'].includes(scenario) || fs.existsSync(__dirname+'/ready')) rows.unshift({uid:staged.id,state:'READY'})
        if (scenario === 'superseded') rows.unshift({uid:'dpl_newer',state:'READY'})
        if (scenario === 'paged') rows.splice(-1,1,{uid:'dpl_prior',state:'READY',meta:deployment.meta})
        console.log(JSON.stringify({deployments:rows,pagination:{next:123}}))
        process.exit(0)
      }
      if (args.includes('/v2/deployments/dpl_candidate/aliases')) {
        fs.writeFileSync(__dirname + '/checked-aliases', 'yes')
        console.log(JSON.stringify({aliases: [{alias: 'sweatbuddy.vercel.app'}]}))
        process.exit(0)
      }
      const host = args.find(arg => arg.startsWith('/v13/deployments/')).split('/').pop()
      if (host === staged.id) { console.log(JSON.stringify(staged)); process.exit(0) }
      assert.ok([staged.url, 'www.sweatbuddies.co'].includes(host))
      const drift = scenario === 'alias drift' && fs.existsSync(__dirname + '/checked-aliases')
      const linked = (scenario.startsWith('alias ') && !drift) || fs.existsSync(__dirname + '/switched')
      if (scenario === 'live moved' && fs.existsSync(__dirname + '/reviewed')) {
        deployment.meta.gitCommitSha = '${head}'
        deployment.id = 'dpl_replaced'
      }
      if (scenario === 'build drift' && fs.existsSync(__dirname + '/ready')) deployment.id = 'dpl_newer'
      console.log(JSON.stringify(host === staged.url || linked ? staged : deployment))
      process.exit(0)
    }
    if (args.includes('wait')) {
      assert.ok(args.includes(staged.id))
      if (scenario === 'migration failed') process.exit(1)
      fs.writeFileSync(__dirname + '/ready', 'yes')
      process.exit(0)
    }
    const command = args.find(arg => ['deploy', 'promote', 'alias'].includes(arg))
    fs.appendFileSync(__dirname + '/actions', (command || 'unexpected') + '\\n')
    if (command === 'deploy') {
      fs.writeFileSync(${JSON.stringify(join(web, 'version.txt'))}, 'changed during deployment')
      assert.equal(fs.readFileSync('apps/web/version.txt', 'utf8'), 'candidate')
      assert.ok(args.includes('--skip-domain'))
      assert.equal(args.includes('--force'), scenario === 'rebuild')
      for (const flag of ['--prod', 'gitCommitSha=${head}', 'sweatbuddiesReviewBase=dpl_example']) {
        assert.ok(args.includes(flag), flag)
      }
    } else if (command === 'promote') {
      assert.equal(args[args.indexOf('promote') + 1], staged.id)
    } else if (command === 'alias') {
      assert.equal(args[args.indexOf('alias') + 1], 'set')
      assert.equal(args[args.indexOf('alias') + 2], staged.id)
      const switched = __dirname + '/switched'
      const first = scenario === 'switch' && !fs.existsSync(switched)
      assert.equal(args[args.indexOf('alias') + 3], first ? 'www.sweatbuddies.co' : 'sweatbuddies.co')
      if (first) fs.writeFileSync(switched, 'yes')
    } else process.exit(9)
    console.log(JSON.stringify({ deployment: staged }))
  `,
  )
  tool(
    'codex',
    `
    if (!args.includes('read-only') || process.env.DATABASE_URL ||
        process.env.DIRECT_URL || process.env.VERCEL_TOKEN) process.exit(8)
    const patch = fs.readFileSync(0, 'utf8')
    if (!patch.includes('+candidate') || !patch.includes('-live') || fs.existsSync('candidate/')) process.exit(7)
    for (const feature of ['shell_tool','unified_exec','apps','plugins','multi_agent','view_image']) {
      if (args[args.indexOf(feature)-1] !== '--disable') process.exit(7)
    }
    fs.appendFileSync(__dirname + '/reviewed', 'yes')
    if (scenario === 'failed CLI') process.exit(1)
    if (scenario === 'missing') process.exit(0)
    if (scenario === 'edited') fs.appendFileSync(${JSON.stringify(join(web, 'version.txt'))}, '!')
    if (scenario === 'branch switched') {
      require('node:child_process').execFileSync('git', [
        '-C', ${JSON.stringify(repo)}, 'symbolic-ref', 'HEAD', 'refs/heads/other'
      ])
    }
    if (scenario === 'new commit') {
      require('node:child_process').execFileSync('git', [
        '-C', ${JSON.stringify(repo)}, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
        'commit', '--allow-empty', '-qm', 'moved'
      ])
    }
    const outcome = scenario.startsWith('block') ? 'block' : scenario === 'incomplete' ? scenario : 'pass'
    const findings = outcome === 'block' || scenario === 'contradiction' ? ['A concrete regression'] : []
    const result = JSON.stringify({ outcome, summary: 'Reviewed', findings })
    const index = args.findIndex(arg => arg === '-o' || arg === '--output-last-message')
    fs.writeFileSync(args[index + 1], scenario === 'malformed' ? '{' : result)
  `,
  )

  const command = {
    'branch switched': 'push',
    locked: 'stage',
    rebuild: 'stage',
    'wrong rebuild': 'stage',
    'build drift': 'prod',
    direct: 'prod',
    'migration failed': 'prod',
    switch: 'alias',
    stage: 'stage',
    'block stage': 'stage',
    paged: 'stage',
    'rolled back': 'stage',
    'ready migration': 'stage',
    running: 'stage',
    'lost migration': 'stage',
    promote: 'promote',
    superseded: 'promote',
    'alias retry': 'alias',
    'alias drift': 'alias',
  }[scenario]
  const args = command ? ['scripts/release.cjs', command] : ['scripts/review-release.cjs']
  if (scenario.endsWith('rebuild')) args.push('--rebuild')
  if (scenario.endsWith('target')) args.push('--check-target')
  const result = spawnSync(process.execPath, args, {
    cwd: web,
    env: {
      ...env,
      SB_CONFIRMED_ROLLBACKS: ['rolled back', 'ready migration'].includes(scenario)
        ? 'dpl_other'
        : '',
      DATABASE_URL: 'fake',
      DIRECT_URL: 'fake',
      VERCEL_TOKEN: 'fake',
      VERCEL_DEPLOYMENT_URL: `https://${target}`,
    },
    encoding: 'utf8',
    timeout: 10000,
  })
  if (result.error) throw result.error
  assert.equal(result.signal, null)
  const shouldPass = [
    'pass',
    'valid target',
    'paged',
    'rolled back',
    'stage',
    'promote',
    'alias retry',
    'switch',
    'direct',
    'rebuild',
  ].includes(scenario)
  assert.equal(result.status === 0, shouldPass, result.stdout + result.stderr)
  if (scenario === 'running') assert.match(result.stderr, /still running/)
  if (scenario === 'lost migration') assert.match(result.stderr, /potentially applied/)
  if (scenario === 'branch switched') assert.match(result.stderr, /push destination/)
  if (scenario === 'migration failed') assert.ok(!fs.existsSync(record))
  if (scenario === 'stage') {
    assert.deepEqual(JSON.parse(fs.readFileSync(record, 'utf8')), {
      id: staged.id,
      sha: head,
      base: deployment.id,
    })
  }
  const expectedActions =
    {
      paged: 'deploy\n',
      'rolled back': 'deploy\n',
      direct: 'deploy\npromote\n',
      'build drift': 'deploy\n',
      rebuild: 'deploy\n',
      'migration failed': 'deploy\n',
      switch: 'alias\nalias\n',
      stage: 'deploy\n',
      promote: 'promote\n',
      'alias retry': 'alias\n',
    }[scenario] ?? ''
  assert.equal(fs.readFileSync(actions, 'utf8'), expectedActions)
  const skip = [
    'locked',
    'rebuild',
    'wrong rebuild',
    'dirty',
    'invalid base',
    'binary source',
    'wrong target',
    'conflicting target',
    'unrecorded target',
    'different target',
    'stale target',
    'alias retry',
    'alias drift',
  ]
  const reviewed = join(bin, 'reviewed')
  const reviews = fs.existsSync(reviewed) ? fs.readFileSync(reviewed, 'utf8') : ''
  assert.equal(reviews, skip.includes(scenario) ? '' : 'yes', result.stdout + result.stderr)
}

for (const scenario of [
  'pass',
  'block',
  'incomplete',
  'contradiction',
  'malformed',
  'missing',
  'failed CLI',
  'invalid base',
  'binary source',
  'dirty',
  'edited',
  'new commit',
  'branch switched',
  'live moved',
  'valid target',
  'wrong target',
  'conflicting target',
  'unrecorded target',
  'different target',
  'stale target',
  'stage',
  'block stage',
  'running',
  'paged',
  'rolled back',
  'ready migration',
  'lost migration',
  'locked',
  'rebuild',
  'wrong rebuild',
  'build drift',
  'direct',
  'migration failed',
  'switch',
  'promote',
  'superseded',
  'alias retry',
  'alias drift',
]) {
  test(`release review — ${scenario}`, () => {
    const dir = fs.mkdtempSync(join(tmpdir(), 'review-test-'))
    try {
      run(dir, scenario)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
}

test('all release entry points use the reviewed release script', () => {
  const { scripts } = require('../package.json')
  assert.equal(scripts['review:release'], 'node scripts/review-release.cjs')
  const entries = Object.entries(scripts).filter(([name]) => /^deploy(:|$)/.test(name))
  assert.deepEqual(Object.fromEntries(entries), {
    deploy: 'node scripts/release.cjs push',
    'deploy:prod': 'node scripts/release.cjs prod',
    'deploy:stage': 'node scripts/release.cjs stage',
    'deploy:promote': 'node scripts/release.cjs promote',
    'deploy:alias:prod': 'node scripts/release.cjs alias',
  })
})

test('both production builds run migrations before building the application', () => {
  for (const config of [require('../vercel.json'), require('../../../vercel.json')]) {
    assert.match(
      config.buildCommand,
      /VERCEL_ENV.*production.*npm run db:migrate:deploy.*next build/,
    )
  }
})
