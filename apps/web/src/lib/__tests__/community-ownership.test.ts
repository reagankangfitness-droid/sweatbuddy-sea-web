// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  directoryReport: { findFirst: vi.fn(), findMany: vi.fn() },
  community: { findMany: vi.fn() },
}))
vi.mock('@/lib/prisma', () => ({ prisma: db }))

import {
  communityOwnershipKey,
  getApprovedCommunityOwnershipKeys,
  getOwnedCommunityOptions,
  hasApprovedCommunityOwnership,
} from '@/lib/community-ownership'

describe('approved directory-club ownership', () => {
  beforeEach(() => vi.resetAllMocks())

  it('denies anonymous requests without querying claims', async () => {
    expect(await hasApprovedCommunityOwnership(null, 'real-club')).toBe(false)
    expect(await getOwnedCommunityOptions(null)).toEqual([])
    expect(db.directoryReport.findFirst).not.toHaveBeenCalled()
  })

  it('requires an explicit approved claim for the authenticated email and exact club', async () => {
    db.directoryReport.findFirst.mockResolvedValue(null)
    expect(await hasApprovedCommunityOwnership({ email: ' Host@Example.com ' }, 'real-club')).toBe(
      false,
    )
    expect(db.directoryReport.findFirst).toHaveBeenCalledWith({
      where: {
        communitySlug: 'real-club',
        issueType: 'claim_club',
        status: 'APPROVED',
        reporterEmail: { equals: 'host@example.com', mode: 'insensitive' },
      },
      select: { id: true },
    })
    db.directoryReport.findFirst.mockResolvedValue({ id: 'approved-claim' })
    expect(await hasApprovedCommunityOwnership({ email: 'host@example.com' }, 'real-club')).toBe(
      true,
    )
  })

  it('does not offer every club to an account without an approved claim', async () => {
    db.directoryReport.findMany.mockResolvedValue([])
    expect(await getOwnedCommunityOptions({ email: 'attacker@example.com' })).toEqual([])
    expect(db.community.findMany).not.toHaveBeenCalled()
  })

  it('restricts selectable live communities to approved slugs', async () => {
    db.directoryReport.findMany.mockResolvedValue([{ communitySlug: 'owned-club' }])
    db.community.findMany.mockResolvedValue([{ slug: 'owned-club', name: 'Owned Club' }])
    expect(await getOwnedCommunityOptions({ email: 'host@example.com' })).toEqual([
      { slug: 'owned-club', name: 'Owned Club' },
    ])
    expect(db.community.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { slug: { in: ['owned-club'] }, isActive: true, moderationStatus: 'LIVE' },
      }),
    )
  })

  it('keeps another host from inheriting an approved club attribution', async () => {
    db.directoryReport.findMany.mockResolvedValue([
      { communitySlug: 'real-club', reporterEmail: 'Owner@Example.com' },
    ])
    const keys = await getApprovedCommunityOwnershipKeys([
      'owner@example.com',
      'attacker@example.com',
    ])
    expect(keys.has(communityOwnershipKey('owner@example.com', 'real-club'))).toBe(true)
    expect(keys.has(communityOwnershipKey('attacker@example.com', 'real-club'))).toBe(false)
    expect(keys.has(communityOwnershipKey('owner@example.com', 'other-club'))).toBe(false)
    expect(db.directoryReport.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ issueType: 'claim_club', status: 'APPROVED' }),
      }),
    )
  })
})
