// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { POST as pulse } from '@/app/api/live/pulse/route'
import { POST as beacon } from '@/app/api/live/beacon/route'
import { POST as presence } from '@/app/api/live/presence/route'
import { POST as directoryReport } from '@/app/api/directory/report/route'
import { POST as safetyReport } from '@/app/api/safety/report/route'

const limit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/rate-limit', () => ({ checkApiRateLimit: limit }))
vi.mock('@/lib/prisma', () => ({ prisma: {} }))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: vi.fn() }))
vi.mock('@/lib/site-presence', () => ({ getAreaActivityPulse: vi.fn() }))

describe('public write abuse limits', () => {
  beforeEach(() => {
    limit.mockReset()
    limit.mockResolvedValue(NextResponse.json({ error: 'limited' }, { status: 429 }))
  })

  it.each([
    ['live/pulse', pulse, 'api'],
    ['live/beacon', beacon, 'api'],
    ['live/presence', presence, 'api'],
    ['directory/report', directoryReport, 'report'],
    ['safety/report', safetyReport, 'report'],
  ] as const)(
    'blocks %s before consuming a request or writing records',
    async (path, handler, tier) => {
      const request = new NextRequest(`https://example.invalid/api/${path}`, {
        method: 'POST',
        body: '{"untrusted":"payload"}',
      })
      const json = vi.spyOn(request, 'json')
      expect((await handler(request)).status).toBe(429)
      expect(limit).toHaveBeenCalledWith(request, tier)
      expect(json).not.toHaveBeenCalled()
      expect(request.bodyUsed).toBe(false)
    },
  )
})
