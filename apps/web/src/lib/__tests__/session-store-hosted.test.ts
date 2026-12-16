import { beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ rows: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: { directorySession: { findMany: mocks.rows } } }))
import { getLiveScheduleRows } from '@/lib/session-store'
import { getUpcomingSessions } from '@/lib/weekly-sessions'
const row = {
  id: 'directory-1',
  communitySlug: 'crew',
  kind: 'RECURRING',
  status: 'LIVE',
  weekday: 'wed',
  eventDate: null,
  startTime: '19:00',
  endTime: '20:00',
  title: 'Old run',
  place: 'Old venue',
  hostedEventId: 'hosted-1',
  hostedEvent: {
    id: 'hosted-1',
    slug: 'new-run',
    status: 'PUBLISHED',
    title: 'Updated run',
    category: 'running',
    priceCents: 1500,
    startsAt: new Date('2026-12-17T01:00:00Z'),
    endsAt: new Date('2026-12-17T02:30:00Z'),
    locationName: 'Bedok Reservoir',
    host: { name: 'Kai', clubName: 'Crew' },
  },
}
beforeEach(() => vi.resetAllMocks())
describe('hosted directory schedule', () => {
  it('reflects host edits and links only the actual hosted occurrence', async () => {
    mocks.rows.mockResolvedValue([row])
    const rows = await getLiveScheduleRows()
    const sessions = getUpcomingSessions(rows, new Date('2026-12-15T00:00:00Z')).flatMap(
      (day) => day.sessions,
    )
    expect(sessions).toHaveLength(1)
    expect(sessions[0]).toMatchObject({
      date: '2026-12-17',
      start: '09:00',
      end: '10:30',
      title: 'Updated run',
      place: 'Bedok Reservoir',
      hostedEventId: 'hosted-1',
      hostedEventSlug: 'new-run',
      hostName: 'Crew',
    })
  })
  it.each(['CANCELLED', 'ARCHIVED'])(
    'removes %s hosted sessions instead of advertising them as drop-ins',
    async (status) => {
      mocks.rows.mockResolvedValue([{ ...row, hostedEvent: { ...row.hostedEvent, status } }])
      expect(await getLiveScheduleRows()).toEqual([])
    },
  )
  it('preserves an ordinary directory session without a hosted link', async () => {
    mocks.rows.mockResolvedValue([{ ...row, hostedEventId: null, hostedEvent: null }])
    expect(await getLiveScheduleRows()).toEqual([
      expect.objectContaining({ weekday: 'wed', title: 'Old run', kind: 'RECURRING' }),
    ])
  })
})
