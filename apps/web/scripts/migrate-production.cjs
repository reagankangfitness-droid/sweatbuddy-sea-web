const path = require('node:path')
const { spawnSync } = require('node:child_process')

function getMigrationUrl(env) {
  const configured = env.DIRECT_URL?.trim() || env.DATABASE_URL?.trim()
  if (!configured) throw new Error('Set DATABASE_URL or DIRECT_URL before running migrations.')
  const url = new URL(configured)
  // Neon transaction pooling does not preserve session advisory-lock ownership.
  // Change only the documented pooler suffix; preserve database, credentials and TLS.
  if (!env.DIRECT_URL?.trim() && url.hostname.endsWith('.neon.tech')) {
    url.hostname = url.hostname.replace('-pooler.', '.')
    url.searchParams.delete('pgbouncer')
  }
  return url.toString()
}

module.exports = { getMigrationUrl }

if (require.main === module) {
  const result = spawnSync(
    process.execPath,
    [
      require.resolve('prisma/build/index.js'),
      'migrate',
      'deploy',
      '--schema=prisma/schema.prisma',
    ],
    {
      cwd: path.resolve(__dirname, '..'),
      env: { ...process.env, DATABASE_URL: getMigrationUrl(process.env) },
      stdio: 'inherit',
    },
  )
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
}
