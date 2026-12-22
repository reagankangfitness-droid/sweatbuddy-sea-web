import { describe, expect, it } from 'vitest'
import { reviewSession, safeSourceUrl, timeConflict } from '../curation-checks'
import type { CurationSession } from '../curation-types'

const today = '2026-12-22'
const timestamp = '2026-12-21T12:00:00Z'
const listing: CurationSession = {
  id: 'incoming',
  status: 'DRAFT',
  kind: 'ONE_OFF',
  communitySlug: 'club',
  hostName: null,
  hostedEventId: null,
  targetId: null,
  category: null,
  sourceUrl: 'https://example.org/meet',
  eventDate: '2026-12-26',
  weekday: null,
  startTime: '19:00',
  endTime: '21:00',
  title: 'Social pickleball',
  place: 'East Court',
  note: null,
  reason: null,
  approxTime: false,
  pausedUntil: null,
  createdBy: 'agent',
  confirmedAt: null,
  verificationNote: null,
  createdAt: timestamp,
  updatedAt: timestamp,
}
const weekly: CurationSession = {
  ...listing,
  id: 'weekly',
  status: 'LIVE',
  kind: 'RECURRING',
  weekday: 'fri',
  eventDate: null,
  confirmedAt: timestamp,
}
const codes = (changes: Partial<CurationSession>, live: CurationSession[] = [], date = today) =>
  reviewSession({ ...listing, ...changes }, { today: date, live }).map((f) => f.code)

describe('curation evidence and timing', () => {
  it('allows absolute HTTP and HTTPS links without credentials', () => {
    expect(safeSourceUrl('  https://example.com/run?club=1  ')).toBe('https://example.com/run?club=1')
    expect(safeSourceUrl('http://example.com')).toBe('http://example.com/')
    for (const bad of [
      null,
      undefined,
      '',
      'not a url',
      '/admin',
      '//example.com',
      'javascript:example',
      'data:text/plain,X',
      'https://u:p@example.com',
    ]) {
      expect(safeSourceUrl(bad)).toBeNull()
    }
    expect(codes({ sourceUrl: 'mailto:host@example.com', place: 'TBC', startTime: null })).toEqual([
      'missing_time',
      'missing_place',
      'missing_source',
    ])
  })
  it('compares the first title time to the Singapore start time for drafts and listings', () => {
    const title = 'SGCHILLS Fun Pickleball #14 on 26 Dec (Sat) 5PM - 7PM | Steven MRT'
    expect(timeConflict(title, '19:00')).toBe(true)
    expect(codes({ title })).toEqual(['time_conflict'])
    expect(codes({ title, status: 'LIVE' })).toEqual(['time_conflict'])
    expect(timeConflict(title, '17:00')).toBe(false)
    expect(timeConflict('Pickleball 5–7pm', '17:00')).toBe(false)
    expect(timeConflict('Pickleball 5–7pm', '19:00')).toBe(true)
    expect(timeConflict('Bootcamp 7.30 a.m.', '07:30')).toBe(false)
    expect(timeConflict('Runners 18:30 – 20:30', '19:00')).toBe(true)
    expect(timeConflict('Late run 12am', '00:00')).toBe(false)
    expect(timeConflict('Lunch run 12pm', '12:00')).toBe(false)
  })
  it('does not infer a time from dates, distances, pace or ambiguous cross-noon ranges', () => {
    for (const title of [
      '26/12 - 5K, 10.5km at 06:00/km',
      '5-10km',
      '6.30 min/km',
      'Social padel 11–1pm',
      '26 Dec · 12 players',
    ]) {
      expect(timeConflict(title, '19:00')).toBe(false)
    }
    expect(timeConflict('7pm run', null)).toBe(false)
  })
  it('distinguishes past and invalid dates from today', () => {
    expect(codes({ eventDate: '2026-12-21' })).toEqual(['past_event'])
    expect(codes({ eventDate: '2027-02-30' })).toEqual(['invalid_date'])
    expect(codes({ eventDate: today })).toEqual([])
  })
})

describe('curation of external sessions', () => {
  it('checks only the next seven days and respects skips and pauses', () => {
    expect(codes(weekly)).toEqual(['holiday'])
    expect(codes(weekly, [], '2026-12-18')).toEqual([])
    expect(codes({ ...weekly, pausedUntil: '2026-12-26' })).toEqual([])
    const cancelled: CurationSession = {
      ...listing,
      status: 'LIVE',
      kind: 'CANCELLATION',
      targetId: weekly.id,
      eventDate: '2026-12-25',
    }
    expect(codes(weekly, [weekly, cancelled])).toEqual([])
    expect(codes(cancelled, [weekly, cancelled])).toEqual([])
    expect(codes({ ...cancelled, id: 'again', status: 'DRAFT' }, [weekly, cancelled])).toEqual(['target'])
  })
  it('measures confirmation age in Singapore calendar days on live schedules only', () => {
    const run = { ...weekly, weekday: 'wed' }
    expect(codes({ ...run, confirmedAt: '2026-11-22T15:59:59Z' })).toEqual(['stale'])
    expect(codes({ ...run, confirmedAt: '2026-11-22T16:00:00Z' })).toEqual([])
    expect(codes({ ...run, confirmedAt: null })).toEqual(['stale'])
    expect(codes({ ...run, confirmedAt: null, status: 'DRAFT' })).toEqual([])
  })
  it('checks the specific live occurrence before an editor can cancel', () => {
    const cancel: CurationSession = {
      ...listing,
      kind: 'CANCELLATION',
      targetId: weekly.id,
      eventDate: '2026-12-25',
      place: '',
      startTime: null,
    }
    expect(codes(cancel, [weekly])).toEqual(['cancellation'])
    expect(codes(cancel, [])).toEqual(['target'])
    expect(codes({ ...cancel, eventDate: '2026-12-26' }, [weekly])).toEqual(['target'])
    expect(codes({ ...cancel, startTime: '17:00' }, [weekly])).toEqual(['target'])
    expect(codes(cancel, [{ ...weekly, communitySlug: 'other' }])).toEqual(['target'])
    expect(codes(cancel, [{ ...weekly, hostedEventId: 'native' }])).toEqual(['target'])
  })
  it('identifies duplicates across one-offs and weekly slots, excluding their originals', () => {
    const other: CurationSession = { ...listing, id: 'original', status: 'LIVE' }
    expect(codes({}, [other])).toEqual(['duplicate'])
    expect(codes({ targetId: other.id }, [other])).toEqual([])
    expect(codes({ targetId: other.id }, [])).toEqual(['target'])
    expect(codes({ eventDate: '2026-12-25' }, [weekly])).toEqual(['duplicate'])
    expect(codes({ eventDate: '2026-12-25' }, [{ ...weekly, pausedUntil: '2026-12-26' }])).toEqual([])
    const unlisted = { ...other, communitySlug: 'unlisted', hostName: 'Run Crew' }
    expect(codes({ communitySlug: 'unlisted', hostName: 'Other Club' }, [unlisted])).toEqual([])
    expect(codes({ communitySlug: 'unlisted', hostName: ' RUN  crew ' }, [unlisted])).toEqual(['duplicate'])
  })
  it('only asks for fee and membership checks when there is evidence', () => {
    expect(codes({})).toEqual([])
    expect(codes({ note: 'Free for everyone' })).toEqual([])
    expect(codes({ note: 'Fee applies' })).toEqual(['price'])
    expect(codes({ note: 'S$36 per player' })).toEqual(['access'])
    expect(codes({ note: 'SGD 15, no membership required' })).toEqual([])
    expect(codes({ note: 'Members only' })).toEqual(['access'])
    expect(codes({ hostName: 'Nike', note: 'Free' })).toEqual(['brand'])
    expect(codes({ note: 'Hosted by Nike, open to all' })).toEqual(['brand'])
    expect(codes({ note: 'Sign up: https://example.org/nike' })).toEqual([])
    expect(codes({ communitySlug: 'unlisted', title: 'Speed dating 5K' })).toEqual(['eligibility'])
  })
  it('ignores host-managed listings and closed records', () => {
    expect(codes({ hostedEventId: 'event', place: '', sourceUrl: null })).toEqual([])
    expect(codes({ status: 'ARCHIVED', place: '' })).toEqual([])
  })
})
