// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({
  host: vi.fn(),
  admin: vi.fn(),
  owner: vi.fn(),
  limit: vi.fn(),
  communityBySlug: vi.fn(),
  reports: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  community: { updateMany: vi.fn(), update: vi.fn(), findUnique: vi.fn() },
  sessions: { updateMany: vi.fn() },
  transaction: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    directoryReport: mocks.reports,
    community: mocks.community,
    directorySession: mocks.sessions,
    $transaction: mocks.transaction,
  },
}))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: mocks.host }))
vi.mock('@/lib/admin-auth', () => ({ isAdminRequestAuthorized: mocks.admin }))
vi.mock('@/lib/community-ownership', () => ({ hasApprovedCommunityOwnership: mocks.owner }))
vi.mock('@/lib/rate-limit', () => ({ checkApiRateLimit: mocks.limit }))
vi.mock('@/lib/directory', () => ({ getCommunityBySlug: mocks.communityBySlug }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

import { POST as confirmSchedule } from '@/app/api/directory/confirm-schedule/route'
import { PATCH as reviewReport } from '@/app/api/admin/inbox/route'

function request(body: unknown, method = 'POST') {
  return new NextRequest('https://example.com/api/directory/confirm-schedule', {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('directory verification trust boundaries', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.limit.mockResolvedValue(null)
    mocks.host.mockResolvedValue(null)
    mocks.admin.mockResolvedValue(false)
    mocks.owner.mockResolvedValue(false)
    mocks.communityBySlug.mockResolvedValue({ slug: 'real-club', name: 'Real Club' })
    mocks.community.findUnique.mockResolvedValue({ slug: 'real-club' })
    mocks.reports.create.mockResolvedValue({ id: 'report-1' })
    mocks.reports.findUnique.mockResolvedValue({
      id: 'report-1',
      issueType: 'claim_club',
      reporterEmail: 'Host@Example.com',
      communitySlug: 'real-club',
    })
    mocks.transaction.mockImplementation(async (promises) => Promise.all(promises))
  })

  it('records anonymous schedule statements as pending reports without changing verification', async () => {
    const response = await confirmSchedule(
      request({
        communitySlug: 'real-club',
        organizerContact: 'owner@real-club.com',
      }),
    )
    expect(response.status).toBe(202)
    expect(await response.json()).toMatchObject({ verified: false, status: 'pending_review' })
    expect(mocks.reports.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ issueType: 'schedule_confirmation', status: 'OPEN' }),
    })
    expect(mocks.sessions.updateMany).not.toHaveBeenCalled()
    expect(mocks.community.updateMany).not.toHaveBeenCalled()
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it('stops rate-limited submissions before storing reports or checking ownership', async () => {
    mocks.limit.mockResolvedValue(
      NextResponse.json({ error: 'Too many requests.' }, { status: 429 }),
    )
    const response = await confirmSchedule(
      request({ communitySlug: 'real-club', organizerContact: '@host' }),
    )
    expect(response.status).toBe(429)
    expect(mocks.reports.create).not.toHaveBeenCalled()
    expect(mocks.owner).not.toHaveBeenCalled()
  })

  it('does not treat a signed-in unrelated host or typed owner contact as authorization', async () => {
    mocks.host.mockResolvedValue({ email: 'attacker@example.com' })
    const response = await confirmSchedule(
      request({ communitySlug: 'real-club', organizerContact: 'real-owner@example.com' }),
    )
    expect(response.status).toBe(202)
    expect(mocks.owner).toHaveBeenCalledWith({ email: 'attacker@example.com' }, 'real-club')
    expect(mocks.sessions.updateMany).not.toHaveBeenCalled()
  })

  it('allows an approved signed-in owner to verify through an atomic transaction', async () => {
    mocks.host.mockResolvedValue({ email: 'host@example.com' })
    mocks.owner.mockResolvedValue(true)
    const response = await confirmSchedule(
      request({ communitySlug: 'real-club', organizerContact: 'host@example.com' }),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ verified: true })
    expect(mocks.transaction).toHaveBeenCalledOnce()
    expect(mocks.sessions.updateMany).toHaveBeenCalledWith({
      where: { communitySlug: 'real-club', status: 'LIVE' },
      data: { confirmedAt: expect.any(Date) },
    })
  })

  it('rejects anonymous admin approval attempts', async () => {
    expect(
      (
        await reviewReport(
          request({ kind: 'report', id: 'report-1', action: 'approve_claim' }, 'PATCH'),
        )
      ).status,
    ).toBe(401)
    expect(mocks.reports.update).not.toHaveBeenCalled()
  })

  it('requires a distinct admin approval action to grant ownership', async () => {
    mocks.admin.mockResolvedValue(true)
    expect(
      (
        await reviewReport(
          request({ kind: 'report', id: 'report-1', action: 'approve_claim' }, 'PATCH'),
        )
      ).status,
    ).toBe(200)
    expect(mocks.reports.update).toHaveBeenCalledWith({
      where: { id: 'report-1' },
      data: { status: 'APPROVED', reporterEmail: 'host@example.com' },
    })
  })

  it('ordinary report resolution never grants ownership or verifies schedules', async () => {
    mocks.admin.mockResolvedValue(true)
    expect(
      (await reviewReport(request({ kind: 'report', id: 'report-1', action: 'resolve' }, 'PATCH')))
        .status,
    ).toBe(200)
    expect(mocks.reports.update).toHaveBeenCalledWith({
      where: { id: 'report-1' },
      data: { status: 'RESOLVED' },
    })
    expect(mocks.sessions.updateMany).not.toHaveBeenCalled()
    expect(mocks.community.update).not.toHaveBeenCalled()
  })

  it('only an admin reviewing a schedule report can approve its verification', async () => {
    mocks.admin.mockResolvedValue(true)
    mocks.reports.findUnique.mockResolvedValue({
      id: 'report-1',
      issueType: 'schedule_confirmation',
      communitySlug: 'real-club',
    })
    expect(
      (
        await reviewReport(
          request({ kind: 'report', id: 'report-1', action: 'verify_schedule' }, 'PATCH'),
        )
      ).status,
    ).toBe(200)
    expect(mocks.transaction).toHaveBeenCalledOnce()
    expect(mocks.community.update).toHaveBeenCalledWith({
      where: { slug: 'real-club' },
      data: { lastVerifiedAt: expect.any(Date) },
    })
  })

  it('cannot approve a nonclaim report as community ownership', async () => {
    mocks.admin.mockResolvedValue(true)
    mocks.reports.findUnique.mockResolvedValue({
      id: 'report-1',
      issueType: 'outdated',
      reporterEmail: 'attacker@example.com',
    })
    expect(
      (
        await reviewReport(
          request({ kind: 'report', id: 'report-1', action: 'approve_claim' }, 'PATCH'),
        )
      ).status,
    ).toBe(400)
    expect(mocks.reports.update).not.toHaveBeenCalled()
  })
})
