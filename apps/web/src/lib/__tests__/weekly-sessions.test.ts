import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  ROTATING_CLUBS,
  formatSessionTime,
  getUpcomingSessions,
  oldestConfirmation,
  seedScheduleRows,
  type ScheduleRow,
} from '../weekly-sessions'
import { parseSessionInput } from '../session-store'

const seed = fs.readFileSync(path.resolve(__dirname, '../../../scripts/seed-directory-v2.js'), 'utf8')
const rows = seedScheduleRows()
const WED_10AM_SGT = new Date('2026-12-09T02:00:00Z')

describe('weekly sessions', () => {
  it('only references listings that exist in the seed', () => {
    for (const slug of new Set([...rows.map((s) => s.communitySlug), ...ROTATING_CLUBS.map((r) => r.slug)])) {
      expect(seed, slug).toContain(`"slug": "${slug}"`)
    }
  })

  it('returns 7 consecutive Singapore days starting today', () => {
    const days = getUpcomingSessions(rows, WED_10AM_SGT)
    expect(days.map((d) => d.date)).toEqual([
      '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15',
    ])
    expect(days[0].weekday).toBe('wed')
    expect(days[3].sessions.filter((s) => s.slug.endsWith('parkrun'))).toHaveLength(3)
  })

  it('uses the Singapore date near midnight UTC', () => {
    expect(getUpcomingSessions(rows, new Date('2026-12-08T23:30:00Z'))[0].weekday).toBe('wed')
  })

  it('drops sessions that started more than an hour ago', () => {
    const today = getUpcomingSessions(rows, new Date('2026-12-09T13:00:00Z'))[0]
    expect(today.sessions.some((s) => s.slug === 'running-department')).toBe(false)
    expect(today.sessions.some((s) => s.slug === 'padel-game-match-social')).toBe(true)
  })

  it('applies one-off events, cancellations and pauses', () => {
    const parkrun = rows.find((r) => r.communitySlug === 'bishan-parkrun')!
    const extra: ScheduleRow[] = [
      { id: 'x1', communitySlug: 'offform', kind: 'ONE_OFF', eventDate: '2026-12-13', startTime: '07:30', title: 'Xmas run', place: 'Clarke Quay' },
      { id: 'x2', communitySlug: 'bishan-parkrun', kind: 'CANCELLATION', eventDate: '2026-12-12', targetId: parkrun.id, title: 'Cancelled', place: '' },
    ]
    const paused = rows.map((r) => (r.communitySlug === 'caliversity' ? { ...r, pausedUntil: '2026-12-14' } : r))
    const days = getUpcomingSessions([...paused, ...extra], WED_10AM_SGT)
    const sat = days.find((d) => d.date === '2026-12-12')!
    const sun = days.find((d) => d.date === '2026-12-13')!
    expect(sat.sessions.some((s) => s.slug === 'bishan-parkrun')).toBe(false)
    expect(sat.sessions.some((s) => s.slug === 'east-coast-park-parkrun')).toBe(true)
    expect(sun.sessions.find((s) => s.slug === 'offform')?.kind).toBe('ONE_OFF')
    expect(sat.sessions.some((s) => s.slug === 'caliversity')).toBe(false)
    expect(days.find((d) => d.date === '2026-12-14')!.sessions.some((s) => s.slug === 'caliversity')).toBe(true)
  })

  it('flags public holidays and reports the oldest confirmation', () => {
    const days = getUpcomingSessions(rows, new Date('2026-12-22T02:00:00Z'))
    expect(days.find((d) => d.date === '2026-12-25')?.holiday).toBe('Christmas Day')
    expect(oldestConfirmation(rows)).toBe('2026-12-09')
  })

  it('formats times', () => {
    expect(formatSessionTime('19:15')).toBe('7:15 PM')
    expect(formatSessionTime('07:00', '09:00')).toBe('7 AM – 9 AM')
    expect(formatSessionTime('12:00')).toBe('12 PM')
  })

  it('validates session input', () => {
    expect(parseSessionInput({ communitySlug: 'mr25', kind: 'RECURRING', weekday: 'sun', startTime: '7:00', title: 'x' })).toHaveProperty('error')
    expect(parseSessionInput({ communitySlug: 'mr25', kind: 'ONE_OFF', startTime: '07:00', title: 'x' })).toHaveProperty('error')
    const ok = parseSessionInput({ communitySlug: 'mr25', kind: 'RECURRING', weekday: 'sun', startTime: '07:00', title: 'Long run', eventDate: '2026-12-13' })
    expect(ok).toHaveProperty('data.eventDate', null)
  })
})
