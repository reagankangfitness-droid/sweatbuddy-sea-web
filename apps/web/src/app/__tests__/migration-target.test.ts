// @vitest-environment node
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { getMigrationUrl } = require('../../../scripts/migrate-production.cjs') as {
  getMigrationUrl: (env: { DATABASE_URL?: string; DIRECT_URL?: string }) => string
}

describe('production migration connection', () => {
  it('uses an explicit direct connection when supplied', () => {
    expect(
      getMigrationUrl({
        DATABASE_URL: 'postgresql://local/pool',
        DIRECT_URL: 'postgresql://direct/db',
      }),
    ).toBe('postgresql://direct/db')
  })

  it('derives only the documented Neon direct hostname and preserves credentials, database and TLS', () => {
    const result = new URL(
      getMigrationUrl({
        DATABASE_URL:
          'postgresql://test_user:fake%40password@ep-test-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true',
      }),
    )
    expect(result.hostname).toBe('ep-test.ap-southeast-1.aws.neon.tech')
    expect(result.username).toBe('test_user')
    expect(result.password).toBe('fake%40password')
    expect(result.pathname).toBe('/neondb')
    expect(result.searchParams.get('sslmode')).toBe('require')
    expect(result.searchParams.has('pgbouncer')).toBe(false)
  })

  it('does not rewrite another database provider’s hostname', () => {
    const configured = 'postgresql://example-pooler.internal/db?sslmode=require'
    expect(getMigrationUrl({ DATABASE_URL: configured })).toBe(configured)
  })

  it('fails before starting a migration when no target is configured', () => {
    expect(() => getMigrationUrl({})).toThrow('Set DATABASE_URL or DIRECT_URL')
  })
})
