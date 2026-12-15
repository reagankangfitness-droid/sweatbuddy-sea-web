// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { checkApiRateLimit, getClientIp, rateLimiters } from '@/lib/rate-limit'

const database = vi.hoisted(() => ({ $queryRaw: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: database }))

const request = () =>
  new NextRequest('https://example.invalid/api/admin/login', {
    headers: { 'x-forwarded-for': '192.0.2.10' },
  })

describe('shared production API limits', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VERCEL', '1')
    for (const tier of Object.keys(rateLimiters) as Array<keyof typeof rateLimiters>) {
      rateLimiters[tier] = null
    }
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('uses a shared database counter without storing raw email or IP identifiers', async () => {
    database.$queryRaw.mockResolvedValue([{ count: 1 }])
    expect(
      await checkApiRateLimit(request(), 'email', 'magic-link:host@example.invalid'),
    ).toBeNull()
    expect(database.$queryRaw).toHaveBeenCalledOnce()
    const values = database.$queryRaw.mock.calls[0].slice(1)
    expect(JSON.stringify(values)).not.toContain('host@example.invalid')
    expect(JSON.stringify(values)).not.toContain('192.0.2.10')
    expect(
      values.some((value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)),
    ).toBe(true)
  })

  it('rejects requests exceeding the durable counter and provides retry guidance', async () => {
    database.$queryRaw.mockResolvedValue([{ count: 6 }])
    const response = await checkApiRateLimit(request(), 'auth')
    expect(response?.status).toBe(429)
    expect(Number(response?.headers.get('Retry-After'))).toBeGreaterThan(0)
    expect(response?.headers.get('Cache-Control')).toBe('no-store')
  })

  it('fails closed when its production backend is unavailable', async () => {
    database.$queryRaw.mockRejectedValue(new Error('unavailable'))
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const response = await checkApiRateLimit(request(), 'auth')
    expect(response?.status).toBe(503)
    expect(response?.headers.get('Retry-After')).toBe('60')
    spy.mockRestore()
  })

  it('uses the database when Redis is unavailable', async () => {
    rateLimiters.auth = {
      limit: vi.fn().mockRejectedValue(new Error('offline')),
    } as unknown as NonNullable<typeof rateLimiters.auth>
    database.$queryRaw.mockResolvedValue([{ count: 1 }])
    expect(await checkApiRateLimit(request(), 'auth')).toBeNull()
    expect(database.$queryRaw).toHaveBeenCalledOnce()
  })

  it('does not accept Upstash’s fail-open timeout response', async () => {
    rateLimiters.auth = {
      limit: vi.fn().mockResolvedValue({ success: true, reason: 'timeout' }),
    } as unknown as NonNullable<typeof rateLimiters.auth>
    database.$queryRaw.mockResolvedValue([{ count: 6 }])
    expect((await checkApiRateLimit(request(), 'auth'))?.status).toBe(429)
    expect(database.$queryRaw).toHaveBeenCalledOnce()
  })

  it('does not trust arbitrary forwarding headers on an unconfigured production proxy', () => {
    vi.stubEnv('VERCEL', '')
    vi.stubEnv('TRUST_PROXY_HEADERS', '')
    expect(getClientIp(request())).toBe('unknown')
  })

  it('uses Vercel’s platform forwarding header before client alternatives', () => {
    const req = new NextRequest('https://example.invalid', {
      headers: { 'x-vercel-forwarded-for': '192.0.2.22', 'x-forwarded-for': '198.51.100.40' },
    })
    expect(getClientIp(req)).toBe('192.0.2.22')
  })
})
