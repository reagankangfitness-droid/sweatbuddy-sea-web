import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { filterCommunities, type DirectoryCommunity } from '@/lib/directory'
import {
  createAdminSessionToken,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from '@/lib/admin-auth'

const WEB_ROOT = path.resolve(__dirname, '../../..')

function readWebFile(relativePath: string): string {
  return fs.readFileSync(path.join(WEB_ROOT, relativePath), 'utf8')
}

const SAMPLE_COMMUNITIES: DirectoryCommunity[] = [
  {
    id: '1',
    slug: 'running-department',
    name: 'Running Department',
    description: 'Weekly Singapore run club around Marina Bay.',
    category: 'running',
    region: 'marina-bay',
    usualArea: 'CBD & Marina Bay',
    meetingPoint: 'Marina Bay Waterfront',
    usualSchedule: 'Wed 7:00 PM & Sat 7:00 AM',
    scheduleDays: ['wed', 'sat'],
    scheduleTimeOfDay: ['evening', 'weekend'],
    paceOrLevel: 'All paces',
    priceType: 'free',
    priceDetails: 'Free weekly runs',
    beginnerFriendly: true,
    soloFriendly: true,
    bestFor: 'First-timers',
    whatToExpect: 'Warm-up and pacer groups',
    vibeTags: ['run-club'],
    joinPlatform: 'website',
    primaryJoinUrl: 'https://www.runningdepartment.com/',
    websiteUrl: 'https://www.runningdepartment.com/',
    instagramHandle: 'runningdepartment',
    stravaUrl: null,
    telegramUrl: null,
    whatsappUrl: null,
    sourceUrl: 'https://www.runningdepartment.com/',
    sourceLabel: 'Official website',
    lastVerifiedAt: '2026-12-08T00:00:00.000Z',
    coverImage: '/banner/run-club.jpg',
    latitude: 1.2931,
    longitude: 103.8572,
    isActive: true,
    moderationStatus: 'LIVE',
    updatedAt: '2026-12-08T00:00:00.000Z',
  },
  {
    id: '2',
    slug: 'five45-cycling-club',
    name: 'FIVE45 Cycling Club',
    description: 'Dawn road cycling peloton on the East Coast.',
    category: 'cycling',
    region: 'east',
    usualArea: 'East Coast',
    meetingPoint: 'Changi Coast Road',
    usualSchedule: 'Sat & Sun 5:45 AM',
    scheduleDays: ['sat', 'sun'],
    scheduleTimeOfDay: ['weekend'],
    paceOrLevel: 'Intermediate',
    priceType: 'paid',
    priceDetails: 'Membership required',
    beginnerFriendly: false,
    soloFriendly: true,
    bestFor: 'Experienced riders',
    whatToExpect: 'Fast peloton',
    vibeTags: ['cycling'],
    joinPlatform: 'website',
    primaryJoinUrl: 'https://five45.cc/',
    websiteUrl: 'https://five45.cc/',
    instagramHandle: null,
    stravaUrl: null,
    telegramUrl: null,
    whatsappUrl: null,
    sourceUrl: 'https://five45.cc/',
    sourceLabel: 'Official website',
    lastVerifiedAt: '2026-12-08T00:00:00.000Z',
    coverImage: '/banner/athletics.jpg',
    latitude: 1.3118,
    longitude: 103.9442,
    isActive: true,
    moderationStatus: 'LIVE',
    updatedAt: '2026-12-08T00:00:00.000Z',
  },
]

describe('SweatBuddies v2 directory contracts', () => {
  it('keeps public layout and proxy free of Clerk auth overhead', () => {
    const layout = readWebFile('src/app/layout.tsx')
    const proxy = readWebFile('src/proxy.ts')

    expect(layout).not.toContain('@clerk/nextjs')
    expect(proxy).not.toContain('@clerk/nextjs')
    expect(proxy).toContain("'/explore': '/'")
    expect(proxy).toContain("'/communities/saved': '/saved'")
    expect(proxy).toContain("'/communities/nominate': '/submit'")
  })

  it('uses OpenFreeMap Positron vector tiles with Daylight Editorial styling', () => {
    const mapSource = readWebFile('src/components/directory/DirectoryMap.tsx')
    expect(mapSource).toContain('https://tiles.openfreemap.org/styles/positron')
    expect(mapSource).toContain('applyDaylightEditorialStyle')
  })

  it('has all canonical v2 pages in place', () => {
    const requiredPages = [
      'src/app/page.tsx',
      'src/app/communities/[slug]/page.tsx',
      'src/app/saved/page.tsx',
      'src/app/submit/page.tsx',
      'src/app/admin/page.tsx',
      'src/app/admin/login/page.tsx',
    ]
    for (const relPath of requiredPages) {
      expect(fs.existsSync(path.join(WEB_ROOT, relPath)), `${relPath} should exist`).toBe(true)
    }
  })

  it('filters communities accurately by category, area, time, fit, price, and query', () => {
    expect(filterCommunities(SAMPLE_COMMUNITIES, { category: 'running' })).toHaveLength(1)
    expect(filterCommunities(SAMPLE_COMMUNITIES, { region: 'east' })).toHaveLength(1)
    expect(filterCommunities(SAMPLE_COMMUNITIES, { when: 'evening' })).toHaveLength(1)
    expect(filterCommunities(SAMPLE_COMMUNITIES, { beginner: true, free: true })).toHaveLength(1)
    expect(filterCommunities(SAMPLE_COMMUNITIES, { q: 'peloton' })[0]?.slug).toBe(
      'five45-cycling-club',
    )
    expect(filterCommunities(SAMPLE_COMMUNITIES, { category: 'hiking' })).toHaveLength(0)
  })

  it('validates signed admin session tokens and rejects tampered tokens', () => {
    process.env.ADMIN_PASSWORD = 'test-admin-password-123'
    process.env.ADMIN_SESSION_SECRET = 'test-session-secret-xyz'

    expect(verifyAdminPassword('test-admin-password-123')).toBe(true)
    expect(verifyAdminPassword('wrong-password')).toBe(false)

    const token = createAdminSessionToken()
    expect(verifyAdminSessionToken(token)).toBe(true)
    expect(verifyAdminSessionToken(`${token}tampered`)).toBe(false)
    expect(verifyAdminSessionToken('admin:123.invalid')).toBe(false)
  })
})
