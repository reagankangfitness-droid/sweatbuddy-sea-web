import { beforeEach, describe, expect, it } from 'vitest'
import {
  createHostMagicToken,
  createHostSessionToken,
  sanitizeAccountNextPath,
  slugifyHostHandle,
  verifyHostMagicToken,
  verifyHostSessionToken,
} from '@/lib/host-auth'
import {
  computeCapacityStats,
  extractSgDateAndTimes,
  formatSgd,
  generateEventSlug,
  generateTicketCode,
  sanitizeCoverImageUrl,
} from '@/lib/hosted-events'
import { buildWhatsAppBlastMessage, getDefaultCoverForCategory } from '@/lib/sg-spots'
import { buildEventIcs } from '@/lib/ics'
import { getUpcomingSessions, type ScheduleRow } from '@/lib/weekly-sessions'

describe('Host utility wedge helpers', () => {
  beforeEach(() => {
    process.env.HOST_SESSION_SECRET = 'test-host-signing-secret-12345'
  })

  it('signs and verifies passwordless magic-link tokens and rejects tampering', () => {
    const token = createHostMagicToken({
      email: 'Host@RunClub.SG',
      name: 'Kai',
      clubName: 'Marina Striders',
      next: '/host/new',
    })

    const payload = verifyHostMagicToken(token)
    expect(payload).not.toBeNull()
    expect(payload?.email).toBe('host@runclub.sg')
    expect(payload?.name).toBe('Kai')
    expect(payload?.clubName).toBe('Marina Striders')
    expect(payload?.next).toBe('/host/new')

    expect(verifyHostMagicToken(`${token}x`)).toBeNull()
    expect(verifyHostMagicToken('not-a-valid-token')).toBeNull()
  })

  it('sanitizes non-host redirect paths on magic-link tokens', () => {
    const token = createHostMagicToken({
      email: 'host@example.com',
      next: 'https://evil.example/phish',
    })
    expect(verifyHostMagicToken(token)?.next).toBe('/host/new')
  })

  it('signs and verifies host session cookies and rejects forged values', () => {
    const token = createHostSessionToken('host_abc123')
    expect(verifyHostSessionToken(token)).toBe('host_abc123')
    expect(verifyHostSessionToken(`${token}tampered`)).toBeNull()
    expect(verifyHostSessionToken('host:host_abc123:9999999999999.bad')).toBeNull()
  })

  it('computes capacity stats accurately for capped and unlimited events', () => {
    expect(computeCapacityStats(null, 42)).toEqual({
      activeCount: 42,
      spotsLeft: null,
      isFull: false,
    })
    expect(computeCapacityStats(20, 14)).toEqual({
      activeCount: 14,
      spotsLeft: 6,
      isFull: false,
    })
    expect(computeCapacityStats(20, 20)).toEqual({
      activeCount: 20,
      spotsLeft: 0,
      isFull: true,
    })
    expect(computeCapacityStats(20, 25)).toEqual({
      activeCount: 25,
      spotsLeft: 0,
      isFull: true,
    })
  })

  it('formats SGD prices and generates clean ticket codes and slugs', () => {
    expect(formatSgd(0)).toBe('Free')
    expect(formatSgd(1500)).toBe('S$15')
    expect(formatSgd(1850)).toBe('S$18.50')

    expect(generateTicketCode()).toMatch(/^SB-[A-Z2-9]{6}$/)
    expect(generateEventSlug('Saturday 5K + Coffee @ Marina!')).toMatch(
      /^saturday-5k-coffee-marina-[a-z2-9]{4}$/,
    )
  })

  it('builds valid RFC 5545 .ics calendar payloads with proper escaping', () => {
    const ics = buildEventIcs({
      uid: 'evt-123',
      title: 'East Coast 5K, Stretch; Coffee',
      description: 'Line 1\nLine 2',
      location: 'Parkland Green, East Coast Park',
      locationUrl: 'https://maps.google.com/?q=Parkland+Green',
      startsAt: new Date('2026-12-12T00:00:00.000Z'), // 8:00 AM SGT
      endsAt: null,
      eventUrl: 'https://sweatbuddy.vercel.app/e/ecp-5k',
    })

    expect(ics).toContain('BEGIN:VCALENDAR\r\n')
    expect(ics).toContain('BEGIN:VEVENT\r\n')
    expect(ics).toContain('UID:evt-123@sweatbuddies.co\r\n')
    expect(ics).toContain('DTSTART:20261212T000000Z\r\n')
    expect(ics).toContain('DTEND:20261212T010000Z\r\n')
    expect(ics).toContain('SUMMARY:East Coast 5K\\, Stretch\\; Coffee\r\n')
    expect(ics).toContain('LOCATION:Parkland Green\\, East Coast Park\r\n')
    expect(ics).toContain('Line 1\\nLine 2')
    expect(ics).toContain('END:VCALENDAR\r\n')
  })

  it('preserves hosted event bridge fields in upcoming directory sessions', () => {
    const now = new Date('2026-12-10T01:00:00.000Z') // Thu 2026-12-10 09:00 SGT
    const rows: ScheduleRow[] = [
      {
        id: 'sess-1',
        communitySlug: 'fast-and-free-running-club',
        kind: 'ONE_OFF',
        eventDate: '2026-12-12',
        startTime: '07:30',
        endTime: '09:00',
        title: 'Saturday Track Session',
        place: 'Kallang Practice Track',
        hostedEventId: 'evt-99',
        hostedEventSlug: 'saturday-track-a1b2',
        hostedEventPriceCents: 1200,
      },
    ]

    const days = getUpcomingSessions(rows, now, 7)
    const sat = days.find((d) => d.date === '2026-12-12')
    expect(sat?.sessions).toHaveLength(1)
    expect(sat?.sessions[0]?.hostedEventId).toBe('evt-99')
    expect(sat?.sessions[0]?.hostedEventSlug).toBe('saturday-track-a1b2')
    expect(sat?.sessions[0]?.hostedEventPriceCents).toBe(1200)
  })

  it('extracts Singapore date/time fields and sanitizes cover URLs safely', () => {
    const extracted = extractSgDateAndTimes(
      new Date('2026-12-12T23:30:00.000Z'), // Sun 2026-12-13 07:30 SGT
      new Date('2026-12-13T01:00:00.000Z'), // Sun 2026-12-13 09:00 SGT
    )
    expect(extracted).toEqual({
      date: '2026-12-13',
      startTime: '07:30',
      endTime: '09:00',
    })

    expect(sanitizeCoverImageUrl('/images/hero/run-club.jpg')).toBe('/images/hero/run-club.jpg')
    expect(sanitizeCoverImageUrl('https://cdn.example.com/photo.jpg')).toBe(
      'https://cdn.example.com/photo.jpg',
    )
    expect(sanitizeCoverImageUrl('javascript:alert(1)')).toBeNull()
    expect(sanitizeCoverImageUrl('/images/../etc/passwd')).toBeNull()
    expect(getDefaultCoverForCategory('pilates')).toContain('/images/communities/')
  })

  it('formats a clean WhatsApp / Telegram group-chat invite blast', () => {
    const msg = buildWhatsAppBlastMessage({
      title: 'Marina Sunrise 5K',
      startsAt: new Date('2026-12-13T23:30:00.000Z'),
      endsAt: new Date('2026-12-14T01:00:00.000Z'),
      locationName: 'Marina Barrage — Green Roof Courtyard',
      priceCents: 0,
      spotsLeft: 4,
      capacity: 20,
      paceOrLevel: 'All paces · No-drop',
      sweatTags: ['Bag drop', 'Coffee after'],
      publicUrl: 'https://web-kappa-two-24.vercel.app/e/marina-5k',
      statusNote: 'Dry & On!',
    })

    expect(msg).toContain('*Marina Sunrise 5K*')
    expect(msg).toContain('4 of 20 spots left')
    expect(msg).toContain('All paces · No-drop · Bag drop · Coffee after')
    expect(msg).toContain('Dry & On!')
    expect(msg).toContain('https://web-kappa-two-24.vercel.app/e/marina-5k')
  })

  it('validates unified /me and /host redirect paths and normalizes public handles', () => {
    expect(sanitizeAccountNextPath('/me')).toBe('/me')
    expect(sanitizeAccountNextPath('/me?tab=profile')).toBe('/me?tab=profile')
    expect(sanitizeAccountNextPath('/host/new?autopublish=1')).toBe('/host/new?autopublish=1')
    expect(sanitizeAccountNextPath('https://evil.example')).toBe('/host/new')

    expect(slugifyHostHandle('@Marina Sunrise Crew!')).toBe('marina-sunrise-crew')
    expect(slugifyHostHandle('  ECP__Runners 2026 ')).toBe('ecp-runners-2026')
  })
})
