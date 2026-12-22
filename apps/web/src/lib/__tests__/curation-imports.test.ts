// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET as events } from '@/app/api/cron/ingest-events/route'
import { GET as telegram } from '@/app/api/cron/ingest-telegram/route'
import { getCurationImportHistory } from '@/lib/curation-imports'
import type { PlatformReport } from '@/lib/ingest/sync-platforms'
import type { SyncReport } from '@/lib/ingest/sync-telegram'

const { create, update, findMany, readPlatforms, readTelegram, revalidate } = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  findMany: vi.fn(),
  readPlatforms: vi.fn(),
  readTelegram: vi.fn(),
  revalidate: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({ prisma: { curationImportRun: { create, update, findMany } } }))
vi.mock('@/lib/ingest/sync-platforms', () => ({ syncPlatformEvents: readPlatforms }))
vi.mock('@/lib/ingest/sync-telegram', () => ({ syncTelegramEvents: readTelegram }))
vi.mock('next/cache', () => ({ revalidatePath: revalidate }))

function request(query = '', authorized = true) {
  return new NextRequest('https://example.test/import' + query, {
    headers: authorized ? { authorization: 'Bearer test-cron' } : {},
  })
}

const report: PlatformReport = {
  dryRun: false,
  discovery: true,
  changed: true,
  live: ['sensitive event name'],
  listings: [
    { label: 'meetup.com/private-club', found: 3 },
    { label: 'luma.com/singapore', found: 1 },
  ],
  drafts: ['draft name'],
  skipped: [],
  updated: [],
  retired: [],
  confirmed: 1,
}

describe('Curation import monitoring', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv('CRON_SECRET', 'test-cron')
    vi.stubEnv('INGEST_EVENTS_LIVE', '1')
    create.mockResolvedValue({ id: 'run-1' })
    update.mockResolvedValue({})
    readPlatforms.mockResolvedValue(report)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  it('does not create records or call the readers before authorization', async () => {
    for (const handler of [events, telegram])
      expect((await handler(request('', false))).status).toBe(401)
    expect(create).not.toHaveBeenCalled()
    expect(readPlatforms).not.toHaveBeenCalled()
    expect(readTelegram).not.toHaveBeenCalled()
  })
  it('records start, provider counts and completion without copying sensitive source details', async () => {
    const result = await events(request('?discover=1'))
    expect(await result.json()).toEqual(report)
    expect(readPlatforms).toHaveBeenCalledWith({ dryRun: false, discovery: true })
    expect(create.mock.invocationCallOrder[0]).toBeLessThan(
      readPlatforms.mock.invocationCallOrder[0],
    )
    expect(create.mock.calls[0][0].data).toMatchObject({
      source: 'platforms',
      dryRun: false,
      status: 'RUNNING',
      startedAt: expect.any(Date),
    })
    expect(update.mock.calls[0][0]).toMatchObject({
      where: { id: 'run-1' },
      data: {
        status: 'SUCCESS',
        finishedAt: expect.any(Date),
        summary: {
          meetupFound: 3,
          lumaFound: 1,
          sources: 2,
          found: 4,
          live: 1,
          drafts: 1,
          confirmed: 1,
        },
      },
    })
    expect(JSON.stringify(update.mock.calls)).not.toMatch(/private-club|sensitive|draft name/)
    expect(revalidate).toHaveBeenCalledWith('/this-week')
  })
  it('preserves dry runs and tracks missed platform reads separately from total failure', async () => {
    vi.stubEnv('INGEST_EVENTS_LIVE', '0')
    readPlatforms.mockResolvedValue({
      ...report,
      dryRun: true,
      changed: false,
      listings: [
        report.listings[0],
        { label: 'luma.com/singapore', found: 0, error: 'raw server error' },
      ],
    })
    await events(request())
    expect(readPlatforms).toHaveBeenCalledWith({ dryRun: true, discovery: undefined })
    expect(create.mock.calls[0][0].data.dryRun).toBe(true)
    expect(update.mock.calls[0][0].data).toMatchObject({
      status: 'PARTIAL',
      summary: { lumaErrors: 1, errors: 1 },
    })
    expect(JSON.stringify(update.mock.calls)).not.toContain('raw server error')
    expect(revalidate).not.toHaveBeenCalled()
    readPlatforms.mockResolvedValue({
      ...report,
      listings: [{ label: 'yourtessera.com sitemap', found: 0, error: 'failure' }],
    })
    await events(request('?dry=1'))
    expect(update.mock.calls[1][0].data).toMatchObject({
      status: 'FAILED',
      summary: { tesseraErrors: 1 },
    })
  })
  it('recognises failures, missing access and incomplete Telegram extraction without retaining posts', async () => {
    const observed: SyncReport = {
      dryRun: true,
      extractions: 2,
      changed: false,
      channels: [
        {
          channel: 'private-channel',
          communitySlug: 'example',
          posts: 5,
          extracted: 2,
          created: 0,
          updated: 1,
          archived: 2,
          notes: ['! secret url', 'Reached the per-run reading limit; ...', '+ live raw post'],
        },
        {
          channel: 'other-channel',
          communitySlug: 'example2',
          posts: 0,
          extracted: 0,
          created: 0,
          updated: 0,
          archived: 0,
          notes: ['No readable posts: ...'],
        },
      ],
    }
    readTelegram.mockResolvedValue(observed)
    expect(await (await telegram(request('?dry=1'))).json()).toEqual(observed)
    expect(readTelegram).toHaveBeenCalledWith({ dryRun: true })
    expect(create.mock.calls[0][0].data).toMatchObject({ source: 'telegram', dryRun: true })
    expect(update.mock.calls[0][0].data).toMatchObject({
      status: 'PARTIAL',
      summary: {
        sources: 2,
        postErrors: 1,
        unreadable: 1,
        deferred: 1,
        posts: 5,
        extractions: 2,
        retired: 2,
      },
    })
    expect(JSON.stringify(update.mock.calls)).not.toMatch(/private-channel|raw post|secret/)
  })
  it('tracks a failed read and preserves the original exception', async () => {
    const error = new Error('sensitive provider details')
    readTelegram.mockRejectedValue(error)
    await expect(telegram(request())).rejects.toBe(error)
    expect(update.mock.calls[0][0].data).toMatchObject({
      status: 'FAILED',
      finishedAt: expect.any(Date),
    })
    expect(JSON.stringify(update.mock.calls)).not.toContain(error.message)
    expect(revalidate).not.toHaveBeenCalled()
  })
  it('runs the reader exactly once even when either history write fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    create.mockRejectedValueOnce(new Error('private database details'))
    expect(await (await events(request())).json()).toEqual(report)
    expect(update).not.toHaveBeenCalled()
    update.mockRejectedValueOnce(new Error('private database details'))
    expect(await (await events(request())).json()).toEqual(report)
    expect(readPlatforms).toHaveBeenCalledTimes(2)
    expect(revalidate).toHaveBeenCalledTimes(2)
    expect(JSON.stringify(warn.mock.calls)).not.toContain('private database details')
  })
  it('only exposes approved numeric summary fields and distinguishes empty history from read failures', async () => {
    const startedAt = new Date('2026-12-12T22:00:00Z')
    findMany
      .mockResolvedValueOnce([
        {
          id: 'latest',
          status: 'SUCCESS',
          startedAt,
          dryRun: false,
          finishedAt: startedAt,
          summary: {
            live: 1,
            posts: -1,
            extra: 555,
            title: 'sensitive',
            found: 'not a count',
            errors: 1.2,
          },
        },
      ])
      .mockResolvedValue([])
    expect(await getCurationImportHistory()).toEqual([
      {
        id: 'latest',
        status: 'SUCCESS',
        dryRun: false,
        source: 'platforms',
        startedAt: startedAt.toISOString(),
        finishedAt: startedAt.toISOString(),
        summary: { live: 1 },
      },
    ])
    expect(await getCurationImportHistory()).toEqual([])
    findMany.mockRejectedValueOnce(new Error('offline'))
    await expect(getCurationImportHistory()).rejects.toThrow('offline')
  })
})
