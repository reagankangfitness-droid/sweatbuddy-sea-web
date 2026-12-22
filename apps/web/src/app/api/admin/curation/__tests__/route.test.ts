// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import type { CurationReview, DirectorySession } from '@prisma/client'
import { GET, PATCH } from '../route'

// Run the real decision service and validation, replacing only external dependencies.
const { auth, invalidate, history, db } = vi.hoisted(() => ({
  auth: vi.fn(),
  invalidate: vi.fn(),
  history: vi.fn(),
  db: {
    $transaction: vi.fn(),
    directorySession: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    curationReview: { findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn() },
    ingestHostRule: { findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn() },
    community: { findFirst: vi.fn() },
  },
}))
vi.mock('@/lib/prisma', () => ({ prisma: db }))
vi.mock('@/lib/admin-auth', () => ({ isAdminRequestAuthorized: auth }))
vi.mock('@/lib/curation-imports', () => ({ getCurationImportHistory: history }))
vi.mock('next/cache', () => ({ revalidatePath: invalidate }))

const url = 'http://localhost/api/admin/curation'
const sessions = db.directorySession
const reviews = db.curationReview
const version = new Date('2026-12-21T17:00:00Z')
const now = new Date('2026-12-21T18:00:00Z') // 22 December in Singapore
const checked = '2026-12-22 · Organiser confirmed by phone'
const fields = {
  title: 'Saturday pickleball',
  place: 'Court 2',
  note: 'Open to everyone.',
  startTime: '19:00',
  endTime: '21:00',
  weekday: null,
  eventDate: '2026-12-26',
  pausedUntil: null,
  approxTime: false,
  sourceUrl: 'https://example.com/saturday',
}
const draft: DirectorySession = {
  ...fields,
  id: 'draft',
  status: 'DRAFT',
  kind: 'ONE_OFF',
  communitySlug: 'club',
  hostName: null,
  category: null,
  hostedEventId: null,
  targetId: null,
  reason: null,
  createdBy: 'agent',
  confirmedAt: null,
  createdAt: version,
  updatedAt: version,
}
const original = { ...draft, id: 'original', status: 'LIVE' }
const conflict = { ...draft, title: 'Pickleball 5–7pm' }
const review: CurationReview = {
  sessionId: draft.id,
  action: 'EDITED',
  verificationNote: checked,
  sessionVersion: version,
  targetVersion: null,
  reviewedAt: version,
}

function decide(overrides: Record<string, unknown> = {}) {
  return PATCH(
    new NextRequest(url, {
      method: 'PATCH',
      body: JSON.stringify({
        id: draft.id,
        version: version.toISOString(),
        targetVersion: null,
        action: 'approve',
        ...overrides,
      }),
    }),
  )
}

function expectNoWrites() {
  expect(sessions.update).not.toHaveBeenCalled()
  expect(sessions.updateMany).not.toHaveBeenCalled()
  expect(sessions.create).not.toHaveBeenCalled()
  expect(reviews.upsert).not.toHaveBeenCalled()
  expect(db.ingestHostRule.upsert).not.toHaveBeenCalled()
  expect(invalidate).not.toHaveBeenCalled()
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now)
  auth.mockResolvedValue(true)
  db.$transaction.mockImplementation((work) => work(db))
  db.community.findFirst.mockResolvedValue({ id: 'club' })
  sessions.findUnique.mockResolvedValue(draft)
  sessions.findMany.mockResolvedValue([])
  sessions.count.mockResolvedValue(0)
  reviews.findMany.mockResolvedValue([])
  db.ingestHostRule.findMany.mockResolvedValue([])
  history.mockResolvedValue([])
})
afterEach(() => {
  vi.useRealTimers()
})

describe('admin curation API', () => {
  it('denies reads and decisions before accessing any data', async () => {
    auth.mockResolvedValue(false)
    for (const response of [await GET(new NextRequest(url)), await decide()]) {
      expect(response.status).toBe(401)
      expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    }
    expect(sessions.findMany).not.toHaveBeenCalled()
    expect(history).not.toHaveBeenCalled()
    expect(db.$transaction).not.toHaveBeenCalled()
  })

  it('prioritises conflicts and keeps review available when import history fails', async () => {
    sessions.findMany.mockResolvedValue([draft, { ...conflict, id: 'conflict' }])
    history.mockRejectedValue(new Error('offline'))
    const response = await GET(new NextRequest(url))
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await response.json()).toMatchObject({
      today: '2026-12-22',
      importsUnavailable: true,
      runs: [],
      queue: [
        { row: { id: 'conflict' }, flags: [{ code: 'time_conflict' }], ready: false },
        { row: { id: draft.id }, ready: true },
      ],
    })
    expectNoWrites()
  })

  it.each([
    { trustHost: true },
    { action: 'approve', changes: { ...fields, verificationNote: null } },
    { action: 'save', changes: { ...fields, verificationNote: null, targetId: 'another' } },
    {
      action: 'save',
      changes: { ...fields, verificationNote: null, sourceUrl: 'javascript:alert(1)' },
    },
  ])(
    'rejects extra authority or unsafe input before starting a transaction (#%#)',
    async (body) => {
      expect((await decide(body)).status).toBe(400)
      expect(db.$transaction).not.toHaveBeenCalled()
    },
  )

  it('never edits a host-managed event', async () => {
    sessions.findUnique.mockResolvedValue({ ...draft, hostedEventId: 'hosted' })
    expect((await decide({ action: 'reject' })).status).toBe(404)
    expectNoWrites()
  })

  it('rejects a stale session version even for a hold', async () => {
    sessions.findUnique.mockResolvedValue({ ...draft, updatedAt: now })
    expect((await decide({ action: 'hold' })).status).toBe(409)
    expectNoWrites()
  })

  it.each([
    ['request', version, now],
    ['saved review', now, version],
  ] as const)(
    'requires rechecking the original if the %s version is stale',
    async (_label, snapshot, reviewedVersion) => {
      const changed = { ...original, updatedAt: now }
      sessions.findUnique
        .mockResolvedValueOnce({ ...draft, targetId: original.id })
        .mockResolvedValueOnce(changed)
      sessions.findMany.mockResolvedValue([changed])
      reviews.findUnique.mockResolvedValue({ ...review, targetVersion: reviewedVersion })
      expect((await decide({ targetVersion: snapshot.toISOString() })).status).toBe(409)
      expectNoWrites()
    },
  )

  it.each([
    ['conflicting time even with a note', conflict, review],
    [
      'a reopened draft without a fresh check',
      draft,
      { ...review, action: 'REOPENED', verificationNote: null },
    ],
    [
      'an expired check after a correction',
      draft,
      { ...review, verificationNote: '2026-12-21 · Checked with host' },
    ],
    ['missing source without confirmation', { ...draft, sourceUrl: null }, null],
    [
      'yesterday’s confirmation',
      { ...draft, sourceUrl: null },
      { ...review, verificationNote: '2026-12-21 · Called organiser' },
    ],
    ['confirmation of a prior version', { ...draft, sourceUrl: null, updatedAt: now }, review],
    [
      'correction awaiting verification',
      draft,
      { ...review, action: 'NEEDS_CHECK', verificationNote: null },
    ],
  ] as const)('blocks approval for %s', async (_label, row, evidence) => {
    sessions.findUnique.mockResolvedValue(row)
    reviews.findUnique.mockResolvedValue(evidence)
    expect((await decide({ version: row.updatedAt.toISOString() })).status).toBe(409)
    expectNoWrites()
  })

  it('checks current live events for duplicates even after verification', async () => {
    sessions.findMany.mockResolvedValue([original])
    reviews.findUnique.mockResolvedValue(review)
    expect((await decide()).status).toBe(409)
    expectNoWrites()
  })

  it('publishes just the verified event without a link or an organiser-wide decision', async () => {
    const row = {
      ...draft,
      communitySlug: 'unlisted',
      hostName: 'Court Crew',
      category: 'pickleball',
      sourceUrl: null,
    }
    sessions.findUnique.mockResolvedValue(row)
    reviews.findUnique.mockResolvedValue(review)
    sessions.update.mockResolvedValue({ ...row, status: 'LIVE', updatedAt: now })
    expect(await (await decide()).json()).toEqual({ id: draft.id, action: 'APPROVED' })
    expect(sessions.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: draft.id, updatedAt: version, status: 'DRAFT' },
      data: { status: 'LIVE', createdBy: 'curator', confirmedAt: now },
    })
    expect(sessions.updateMany).not.toHaveBeenCalled()
    expect(db.ingestHostRule.upsert).not.toHaveBeenCalled()
    expect(reviews.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          action: 'APPROVED',
          sessionVersion: now,
          verificationNote: checked,
        }),
      }),
    )
    expect(invalidate).toHaveBeenCalledWith('/this-week', 'page')
  })

  it('rechecks the organiser’s block at decision time', async () => {
    sessions.findUnique.mockResolvedValue({
      ...draft,
      communitySlug: 'unlisted',
      hostName: 'Court Crew',
      category: 'pickleball',
    })
    db.ingestHostRule.findUnique.mockResolvedValue({ verdict: 'BLOCKED' })
    expect((await decide()).status).toBe(409)
    expect(db.ingestHostRule.findUnique).toHaveBeenCalledWith({ where: { hostKey: 'court crew' } })
    expectNoWrites()
  })

  it.each([
    ['save', 'DRAFT'],
    ['reject', 'REJECTED'],
    ['hold', 'HELD'],
  ])('leaves the live listing untouched on %s', async (action, status) => {
    const live = { ...original, title: conflict.title }
    sessions.findUnique.mockResolvedValue(live)
    sessions.findMany.mockResolvedValue([live])
    sessions.create.mockResolvedValue({ ...draft, targetId: live.id, status, updatedAt: now })
    const changes = action === 'save' ? { ...fields, verificationNote: checked } : undefined
    expect((await decide({ id: live.id, action, changes })).status).toBe(200)
    expect(sessions.create).toHaveBeenCalledOnce()
    const data = sessions.create.mock.calls[0][0].data
    expect(data).toMatchObject({
      targetId: live.id,
      status,
      confirmedAt: null,
      title: changes?.title ?? live.title,
    })
    expect(data).not.toHaveProperty('verificationNote')
    expect(sessions.update).not.toHaveBeenCalled()
    expect(sessions.updateMany).not.toHaveBeenCalled()
    expect(reviews.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          sessionId: draft.id,
          targetVersion: version,
          verificationNote: changes?.verificationNote ?? null,
        }),
      }),
    )
    expect(invalidate).not.toHaveBeenCalled()
  })

  it('allows a corrected time to be saved without silently verifying the draft', async () => {
    sessions.findUnique.mockResolvedValue(conflict)
    sessions.update.mockResolvedValue({ ...draft, updatedAt: now })
    const changes = { ...fields, verificationNote: null }
    const response = await decide({ action: 'save', changes })
    expect(await response.json()).toEqual({ id: draft.id, action: 'NEEDS_CHECK' })
    expect(sessions.update.mock.calls[0][0].data).toMatchObject({
      title: fields.title,
      status: 'DRAFT',
      confirmedAt: null,
    })
    expect(reviews.upsert.mock.calls[0][0].update).toMatchObject({
      action: 'NEEDS_CHECK',
      verificationNote: null,
      sessionVersion: now,
    })
    expect(invalidate).not.toHaveBeenCalled()
  })

  it('rejects a confirmation note from the previous Singapore day', async () => {
    const changes = { ...fields, verificationNote: '2026-12-21 · Checked the schedule' }
    expect((await decide({ action: 'save', changes })).status).toBe(400)
    expectNoWrites()
  })

  it('keeps a cancellation tied to its original occurrence', async () => {
    const weekly = { ...original, kind: 'RECURRING', weekday: 'sat', eventDate: null }
    sessions.findUnique
      .mockResolvedValueOnce({ ...draft, targetId: weekly.id, kind: 'CANCELLATION' })
      .mockResolvedValueOnce(weekly)
    sessions.findMany.mockResolvedValue([weekly])
    const changes = { ...fields, verificationNote: checked, eventDate: '2027-01-02' }
    expect(
      (await decide({ action: 'save', targetVersion: version.toISOString(), changes })).status,
    ).toBe(400)
    expectNoWrites()
  })

  it('hides database error details from the response', async () => {
    db.$transaction.mockRejectedValue(new Error('private details'))
    const response = await decide()
    expect(response.status).toBe(503)
    expect(await response.text()).not.toContain('private details')
  })
})

describe('undo a published correction', () => {
  const live = { ...draft, targetId: original.id, status: 'LIVE' }
  const previous = { ...original, status: 'ARCHIVED' }
  beforeEach(() => {
    sessions.findUnique.mockResolvedValueOnce(live).mockResolvedValueOnce({ ...previous })
    reviews.findUnique.mockResolvedValue({ ...review, action: 'APPROVED', targetVersion: version })
  })

  it('restores the prior listing, returns the correction to draft and records the new versions', async () => {
    sessions.update
      .mockResolvedValueOnce({ ...original, updatedAt: now })
      .mockResolvedValueOnce({ ...draft, updatedAt: now })
    expect(
      await (await decide({ action: 'reopen', targetVersion: version.toISOString() })).json(),
    ).toEqual({ id: draft.id, action: 'REOPENED' })
    expect(sessions.update.mock.calls).toEqual([
      [{ where: { id: original.id, updatedAt: version }, data: { status: 'LIVE' } }],
      [
        {
          where: { id: live.id, updatedAt: version, status: 'LIVE' },
          data: { status: 'DRAFT', confirmedAt: null },
        },
      ],
    ])
    expect(reviews.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: {
          action: 'REOPENED',
          verificationNote: null,
          targetVersion: now,
          sessionVersion: now,
        },
      }),
    )
    expect(invalidate).toHaveBeenCalledWith('/map')
  })

  it.each(['original changed', 'later draft depends on it'])(
    'refuses unsafe undo if %s',
    async (reason) => {
      if (reason === 'original changed')
        reviews.findUnique.mockResolvedValue({ ...review, action: 'APPROVED', targetVersion: now })
      else sessions.count.mockResolvedValue(1)
      expect(
        (await decide({ action: 'reopen', targetVersion: version.toISOString() })).status,
      ).toBe(409)
      expectNoWrites()
    },
  )
})
