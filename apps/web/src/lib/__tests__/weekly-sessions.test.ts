import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  RECURRING_SESSIONS,
  ROTATING_CLUBS,
  formatSessionTime,
  getUpcomingSessions,
} from '../weekly-sessions'

const seed = fs.readFileSync(path.resolve(__dirname, '../../../scripts/seed-directory-v2.js'), 'utf8')

describe('weekly sessions', () => {
  it('only references listings that exist in the seed', () => {
    for (const slug of new Set([...RECURRING_SESSIONS.map((s) => s.slug), ...ROTATING_CLUBS.map((r) => r.slug)])) {
      expect(seed, slug).toContain(`"slug": "${slug}"`)
    }
  })

  it('returns 7 consecutive Singapore days starting today', () => {
    // Wed 9 Dec 2026, 10:00 in Singapore (02:00 UTC)
    const days = getUpcomingSessions(new Date('2026-12-09T02:00:00Z'))
    expect(days.map((d) => d.date)).toEqual([
      '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15',
    ])
    expect(days[0].weekday).toBe('wed')
    expect(days[3].sessions.filter((s) => s.slug.endsWith('parkrun'))).toHaveLength(3)
  })

  it('uses the Singapore date near midnight UTC', () => {
    // 23:30 UTC Tue = 07:30 Wed in Singapore
    expect(getUpcomingSessions(new Date('2026-12-08T23:30:00Z'))[0].weekday).toBe('wed')
  })

  it('drops sessions that started more than an hour ago', () => {
    // Wed 21:00 Singapore: the 19:15 Running Department run has passed, 20:00 padel has not
    const today = getUpcomingSessions(new Date('2026-12-09T13:00:00Z'))[0]
    expect(today.sessions.some((s) => s.slug === 'running-department')).toBe(false)
    expect(today.sessions.some((s) => s.slug === 'padel-game-match-social')).toBe(true)
  })

  it('flags public holidays', () => {
    const days = getUpcomingSessions(new Date('2026-12-22T02:00:00Z'))
    expect(days.find((d) => d.date === '2026-12-25')?.holiday).toBe('Christmas Day')
  })

  it('formats times', () => {
    expect(formatSessionTime('19:15')).toBe('7:15 PM')
    expect(formatSessionTime('07:00', '09:00')).toBe('7 AM – 9 AM')
    expect(formatSessionTime('12:00')).toBe('12 PM')
  })
})
