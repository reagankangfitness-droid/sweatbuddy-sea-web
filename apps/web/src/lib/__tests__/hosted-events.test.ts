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
  computeAttendeeReliabilityMap,
  computeCancelCutoffState,
  computeCapacityStats,
  computeGroupBucketStats,
  extractSgDateAndTimes,
  formatSgd,
  generateEventSlug,
  generateTicketCode,
  parseEventGroupBuckets,
  sanitizeCoverImageUrl,
} from '@/lib/hosted-events'
import { buildWhatsAppBlastMessage, getDefaultCoverForCategory } from '@/lib/sg-spots'
import {
  POSTER_THEMES,
  encodePosterCover,
  getNextShuffledCover,
  isPosterCover,
  parsePosterCover,
} from '@/lib/poster-studio'
import {
  computePlatformFeeCents,
  extractClientIp,
  extractTicketCodeFromQrPayload,
  generateDoorToken,
} from '@/lib/host-ops'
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
    expect(sanitizeAccountNextPath('/e/social-run-abcd/ticket/SB-12345678#feedback')).toBe('/e/social-run-abcd/ticket/SB-12345678#feedback')
    expect(sanitizeAccountNextPath('/e/../../evil.example/ticket/SB-12345678')).toBe('/host/new')
    expect(sanitizeAccountNextPath('//evil.example/e/run/ticket/SB-12345678')).toBe('/host/new')

    expect(slugifyHostHandle('@Marina Sunrise Crew!')).toBe('marina-sunrise-crew')
    expect(slugifyHostHandle('  ECP__Runners 2026 ')).toBe('ecp-runners-2026')
  })

  it('parses pace/wave group buckets and computes per-group live spots & waitlists', () => {
    const buckets = parseEventGroupBuckets([
      { label: '5K Chill', capacity: 2 },
      { label: '5k chill', capacity: 99 }, // duplicate ignored
      { label: '10K Tempo', capacity: null },
      { label: '  ', capacity: 5 }, // blank ignored
    ])
    expect(buckets).toEqual([
      { label: '5K Chill', capacity: 2 },
      { label: '10K Tempo', capacity: null },
    ])

    const now = new Date('2026-12-11T04:00:00.000Z')
    const futureHold = new Date('2026-12-11T04:10:00.000Z')
    const expiredHold = new Date('2026-12-11T03:50:00.000Z')
    const stats = computeGroupBucketStats(
      buckets,
      [
        { groupLabel: '5K Chill', status: 'CONFIRMED', expiresAt: null },
        { groupLabel: '5K Chill', status: 'PENDING_PAYMENT', expiresAt: futureHold },
        { groupLabel: '5K Chill', status: 'PENDING_PAYMENT', expiresAt: expiredHold },
        { groupLabel: '5K Chill', status: 'WAITLISTED', expiresAt: null },
        { groupLabel: '10K Tempo', status: 'CONFIRMED', expiresAt: null },
      ],
      now,
    )

    expect(stats[0]).toMatchObject({
      label: '5K Chill',
      confirmedCount: 1,
      activeCount: 2,
      waitlistCount: 1,
      spotsLeft: 0,
      isFull: true,
    })
    expect(stats[1]).toMatchObject({
      label: '10K Tempo',
      confirmedCount: 1,
      spotsLeft: null,
      isFull: false,
    })
  })

  it('evaluates cancellation cutoff windows accurately', () => {
    const startsAt = new Date('2026-12-12T00:00:00.000Z') // Sat 08:00 SGT
    const before = new Date('2026-12-10T23:00:00.000Z') // 25h before
    const after = new Date('2026-12-11T01:00:00.000Z') // 23h before

    expect(computeCancelCutoffState(startsAt, null, after).isPastCutoff).toBe(false)
    expect(computeCancelCutoffState(startsAt, 24, before).isPastCutoff).toBe(false)
    expect(computeCancelCutoffState(startsAt, 24, after).isPastCutoff).toBe(true)
    expect(computeCancelCutoffState(startsAt, 24, after).label).toBe(
      'Cancel up to 24h before start',
    )
  })

  it('computes attendee reliability tiers (regulars vs no-show flakes) across past events', () => {
    const now = new Date('2026-12-11T04:00:00.000Z')
    const lastWeek = new Date('2026-12-04T00:00:00.000Z')
    const inProgress = new Date('2026-12-11T03:30:00.000Z') // 30m ago -> must NOT count as no-show

    const map = computeAttendeeReliabilityMap(
      [
        {
          email: 'regular@sg.com',
          status: 'CONFIRMED',
          checkedInAt: lastWeek,
          eventStartsAt: lastWeek,
        },
        {
          email: 'regular@sg.com',
          status: 'CONFIRMED',
          checkedInAt: lastWeek,
          eventStartsAt: lastWeek,
        },
        {
          email: 'regular@sg.com',
          status: 'CONFIRMED',
          checkedInAt: lastWeek,
          eventStartsAt: lastWeek,
        },
        { email: 'flake@sg.com', status: 'CONFIRMED', checkedInAt: null, eventStartsAt: lastWeek },
        { email: 'flake@sg.com', status: 'CONFIRMED', checkedInAt: null, eventStartsAt: lastWeek },
        {
          email: 'active@sg.com',
          status: 'CONFIRMED',
          checkedInAt: null,
          eventStartsAt: inProgress,
        },
      ],
      now,
    )

    expect(map['regular@sg.com']).toMatchObject({
      tier: 'regular',
      attendedCount: 3,
      badgeLabel: '3/3 attended · Regular',
    })
    expect(map['flake@sg.com']).toMatchObject({
      tier: 'flake',
      noShowCount: 2,
      badgeLabel: '0/2 attended',
    })
    expect(map['active@sg.com']).toMatchObject({ tier: 'first_timer', noShowCount: 0 })
  })

  it('embeds exact GEO coordinates and Strava route URL into .ics calendar invites', () => {
    const ics = buildEventIcs({
      uid: 'evt-geo-1',
      title: 'Marina Barrage Sunrise 5K',
      location: 'Marina Barrage',
      latitude: 1.2806,
      longitude: 103.8706,
      routeUrl: 'https://www.strava.com/routes/123456',
      startsAt: new Date('2026-12-12T23:30:00.000Z'),
      endsAt: null,
      eventUrl: 'https://web-kappa-two-24.vercel.app/e/marina-5k',
    })

    expect(ics).toContain('GEO:1.2806;103.8706\r\n')
    expect(ics).toContain('Route: https://www.strava.com/routes/123456')
    expect(ics).toContain('Map: https://maps.google.com/?q=1.2806\\,103.8706')
  })

  it('encodes, parses, sanitizes, and shuffles Poster Studio covers cleanly', () => {
    const encoded = encodePosterCover('swiss-flyer', 'mono')
    expect(encoded).toBe('poster:swiss-flyer:mono')
    expect(isPosterCover(encoded)).toBe(true)
    expect(isPosterCover('/images/hero/run-club.jpg')).toBe(false)

    const parsed = parsePosterCover(encoded)
    expect(parsed?.theme.id).toBe('swiss-flyer')
    expect(parsed?.fontStyle).toBe('mono')

    // Valid poster strings pass through sanitizeCoverImageUrl; unknown themes are rejected
    expect(sanitizeCoverImageUrl('poster:marina-sunrise:editorial')).toBe(
      'poster:marina-sunrise:editorial',
    )
    expect(sanitizeCoverImageUrl('poster:night-track')).toBe('poster:night-track:mono')
    expect(sanitizeCoverImageUrl('poster:nonexistent-theme:sans')).toBeNull()

    // Shuffle interleaves posters and category photos without getting stuck
    const first = getNextShuffledCover('/images/unrelated.jpg', 'running')
    expect(first).toBe(encodePosterCover(POSTER_THEMES[0].id, POSTER_THEMES[0].defaultFont))
    const second = getNextShuffledCover(first, 'running')
    expect(second).not.toBe(first)
    expect(second.startsWith('/images/')).toBe(true)
  })

  it('computes Stripe Connect platform fees, parses QR payloads, extracts client IPs, and generates door tokens', () => {
    expect(computePlatformFeeCents(2000, 500)).toBe(100) // 5% of S$20 = S$1
    expect(computePlatformFeeCents(0, 500)).toBe(0)
    expect(computePlatformFeeCents(100, 99999)).toBe(25) // clamped to max 25%

    expect(
      extractTicketCodeFromQrPayload(
        'https://web-kappa-two-24.vercel.app/e/sunrise-5k/ticket/SB-AB12CD',
      ),
    ).toBe('SB-AB12CD')
    expect(extractTicketCodeFromQrPayload('sb-xy98zq')).toBe('SB-XY98ZQ')
    expect(extractTicketCodeFromQrPayload('not a valid ticket')).toBeNull()

    const req = new Request('https://example.com', {
      headers: { 'x-forwarded-for': '203.0.113.42, 10.0.0.1' },
    })
    expect(extractClientIp(req)).toBe('203.0.113.42')

    const tokenA = generateDoorToken()
    const tokenB = generateDoorToken()
    expect(tokenA).toMatch(/^[a-f0-9]{48}$/)
    expect(tokenA).not.toBe(tokenB)
  })
})
