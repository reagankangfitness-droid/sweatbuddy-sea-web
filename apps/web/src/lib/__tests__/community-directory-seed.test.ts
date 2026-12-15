import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getCommunitySeedBySlug, getPublicCommunitySeeds } from '@/lib/community-directory-seed'

describe('community directory publication gate', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-15T00:00:00Z'))
  })
  afterEach(() => vi.useRealTimers())
  it('publishes only the verified joinable seed shortlist', () => {
    expect(getPublicCommunitySeeds().map((community) => community.slug)).toEqual([
      'fast-and-free-running-club',
      'mr25',
      'chill-pace-run-club',
      'offform',
      'founders-running-club-singapore',
      'runninghour',
      'singapore-frontrunners',
      'singapore-runners-club',
      'run-jpg',
      'urban-milers',
      'caliversity',
    ])
  })

  it('does not expose research-queue seeds through detail lookup', () => {
    expect(getCommunitySeedBySlug('singapore-pickleball-meetup-group')).toBeNull()
    expect(getCommunitySeedBySlug('boulder-without-borders')).toBeNull()
    expect(getCommunitySeedBySlug('metasport')).toBeNull()
    expect(getCommunitySeedBySlug('fitfam-singapore')).toBeNull()
    expect(getCommunitySeedBySlug('caliversity')?.category).toBe('calisthenics')
  })

  it('withdraws stale seed listings after the verification window expires', () => {
    vi.setSystemTime(new Date('2026-12-15T00:00:00Z'))
    expect(getPublicCommunitySeeds()).toEqual([])
    expect(getCommunitySeedBySlug('caliversity')).toBeNull()
  })
})
