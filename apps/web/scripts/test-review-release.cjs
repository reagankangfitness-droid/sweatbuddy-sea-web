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
  const env = { HOME: dir, PATH: `${bin}:/usr/bin:/bin`, TMPDIR: dir }
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' }).trim()
  const commit = (label) => {
    fs.writeFileSync(join(web, 'version.txt'), label)
    git('add', '.')
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', label)
    return git('rev-parse', 'HEAD')
  }
  git('init', '-q')
  fs.copyFileSync(join(__dirname, 'review-release.cjs'), join(web, 'scripts/review-release.cjs'))
  const live = commit('live')
  const head = commit('candidate')
  if (scenario === 'dirty') fs.writeFileSync(join(web, 'untracked.txt'), 'extra')

  const target = 'sweatbuddy-example.vercel.app'
  const deployment = {
    id: 'dpl_example',
    name: 'sweatbuddy',
    target: 'production',
    readyState: 'READY',
    url: 'sweatbuddy-live.vercel.app',
    meta: { gitCommitSha: scenario === 'invalid base' ? 'unknown' : live },
  }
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
    if (!args.includes('api')) process.exit(9)
    const deployment = ${JSON.stringify(deployment)}
    if (args.includes('/v13/deployments/${target}')) {
      deployment.id = 'dpl_candidate'
      deployment.url = '${target}'
      if (scenario === 'valid target') deployment.meta.gitCommitSha = '${head}'
    } else if (scenario === 'live moved' && fs.existsSync(__dirname + '/reviewed')) {
      deployment.meta.gitCommitSha = '${head}'
      deployment.id = 'dpl_replaced'
    }
    console.log(JSON.stringify(deployment))
  `,
  )
  tool(
    'codex',
    `
    if (!args.includes('read-only') || process.env.DATABASE_URL ||
        process.env.DIRECT_URL || process.env.VERCEL_TOKEN) process.exit(8)
    fs.writeFileSync(__dirname + '/reviewed', 'yes')
    if (scenario === 'failed CLI') process.exit(1)
    if (scenario === 'missing') process.exit(0)
    if (scenario === 'edited') fs.appendFileSync(${JSON.stringify(join(web, 'version.txt'))}, '!')
    if (scenario === 'new commit') {
      require('node:child_process').execFileSync('git', [
        '-C', ${JSON.stringify(repo)}, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
        'commit', '--allow-empty', '-qm', 'moved'
      ])
    }
    const outcome = ['block', 'incomplete'].includes(scenario) ? scenario : 'pass'
    const findings = ['block', 'contradiction'].includes(scenario) ? ['A concrete regression'] : []
    const result = JSON.stringify({ outcome, summary: 'Reviewed', findings })
    const index = args.findIndex(arg => arg === '-o' || arg === '--output-last-message')
    fs.writeFileSync(args[index + 1], scenario === 'malformed' ? '{' : result)
  `,
  )

  const args = ['scripts/review-release.cjs']
  if (scenario.endsWith('target')) args.push('--check-target')
  const result = spawnSync(process.execPath, args, {
    cwd: web,
    env: {
      ...env,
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
  const shouldPass = ['pass', 'valid target'].includes(scenario)
  assert.equal(result.status === 0, shouldPass, result.stdout + result.stderr)
  if (scenario !== 'wrong target') {
    const expected = !['dirty', 'invalid base'].includes(scenario)
    assert.equal(fs.existsSync(join(bin, 'reviewed')), expected, result.stdout + result.stderr)
  }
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
  'dirty',
  'edited',
  'new commit',
  'live moved',
  'valid target',
  'wrong target',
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

test('every release command reviews before any external action', () => {
  const { scripts } = require('../package.json')
  assert.equal(scripts['review:release'], 'node scripts/review-release.cjs')
  for (const [name, command] of Object.entries(scripts)) {
    if (name !== 'deploy' && !name.startsWith('deploy:')) continue
    const gate = ['deploy:promote', 'deploy:alias:prod'].includes(name)
      ? 'npm run review:release -- --check-target'
      : 'npm run review:release'
    const steps = command.split(' && ')
    if (steps[0] === 'npm run ensure:clean') steps.shift()
    assert.equal(steps[0], gate, name)
    assert.ok(steps.length > 1)
  }
  assert.match(scripts['deploy:stage'], /--prod --skip-domain/)
})
