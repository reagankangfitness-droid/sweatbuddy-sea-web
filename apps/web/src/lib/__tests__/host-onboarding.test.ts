// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  directoryReport: { findMany: vi.fn() },
  community: { findMany: vi.fn() },
}))
vi.mock('@/lib/prisma', () => ({ prisma: db }))

import { getClubClaimStatus, getLatestSetupClub } from '@/lib/host-onboarding'

const email = ' Host@Example.com '
const club = { slug: 'weekend-runners', name: 'Weekend Runners' }

describe('organiser setup', () => {
  beforeEach(() => vi.resetAllMocks())

  it('does not look up other claims for a blank email or slug', async () => {
    expect(await getClubClaimStatus(' ', club.slug)).toBe('none')
    expect(await getClubClaimStatus(email, '')).toBe('none')
    expect(await getLatestSetupClub('')).toBeNull()
    expect(db.directoryReport.findMany).not.toHaveBeenCalled()
  })

  it('scopes the read to this account and club and leaves missing claims unclaimed', async () => {
    db.directoryReport.findMany.mockResolvedValue([])
    expect(await getClubClaimStatus(email, club.slug)).toBe('none')
    expect(db.directoryReport.findMany).toHaveBeenCalledWith({
      where: {
        issueType: 'claim_club',
        communitySlug: club.slug,
        reporterEmail: { equals: 'host@example.com', mode: 'insensitive' },
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      select: { communitySlug: true, status: true },
    })
  })

  it.each([
    [['OPEN'], 'pending'],
    [['RESOLVED'], 'declined'],
    [['DISMISSED', 'OPEN'], 'declined'],
    [['OPEN', 'DISMISSED'], 'pending'],
    [['OPEN', 'APPROVED'], 'approved'],
    [['APPROVED', 'DISMISSED'], 'approved'],
    [['UNKNOWN'], 'none'],
  ] as const)('maps newest-first decisions %j to %s', async (rows, expected) => {
    db.directoryReport.findMany.mockResolvedValue(
      rows.map((status) => ({ communitySlug: club.slug, status })),
    )
    expect(await getClubClaimStatus(email, club.slug)).toBe(expected)
  })

  it('resumes the newest live listing by claim update, ignoring closed or missing clubs', async () => {
    db.directoryReport.findMany.mockResolvedValue([
      { communitySlug: 'closed', status: 'DISMISSED' },
      { communitySlug: 'delisted', status: 'OPEN' },
      { communitySlug: club.slug, status: 'OPEN' },
      { communitySlug: 'another-club', status: 'APPROVED' },
      { communitySlug: club.slug, status: 'APPROVED' },
    ])
    db.community.findMany.mockResolvedValue([{ slug: 'another-club', name: 'Another' }, club])
    expect(await getLatestSetupClub(email)).toEqual({ ...club, status: 'approved' })
    expect(db.community.findMany).toHaveBeenCalledWith({
      where: {
        slug: { in: ['delisted', club.slug, 'another-club'] },
        isActive: true,
        moderationStatus: 'LIVE',
      },
      select: { slug: true, name: true },
    })
  })

  it('lets a pending organiser resume setup without suggesting ownership', async () => {
    db.directoryReport.findMany.mockResolvedValue([{ communitySlug: club.slug, status: 'OPEN' }])
    db.community.findMany.mockResolvedValue([club])
    expect(await getLatestSetupClub(email)).toEqual({ ...club, status: 'pending' })
  })

  it('has no card when claims were closed or no longer match a live listing', async () => {
    db.directoryReport.findMany.mockResolvedValueOnce([
      { communitySlug: club.slug, status: 'RESOLVED' },
    ])
    expect(await getLatestSetupClub(email)).toBeNull()
    expect(db.community.findMany).not.toHaveBeenCalled()
    db.directoryReport.findMany.mockResolvedValue([
      { communitySlug: club.slug, status: 'APPROVED' },
    ])
    db.community.findMany.mockResolvedValue([])
    expect(await getLatestSetupClub(email)).toBeNull()
  })
})
