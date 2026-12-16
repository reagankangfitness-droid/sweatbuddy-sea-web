import { prisma } from '@/lib/prisma'
import {
  getVibeTagLabel,
  type HostTrustSummary,
  type HostVerificationReason,
} from '@/lib/host-trust-shared'

export * from '@/lib/host-trust-shared'

const VERIFICATION_LABELS: Record<Exclude<HostVerificationReason, null>, string> = {
  admin: 'Verified by SweatBuddies',
  stripe_kyc: 'ID & payout verified via Stripe',
  irl_track_record: 'Verified IRL track record',
}

/**
 * Compute a host's live Trust & Safety summary:
 * - Verified Host badge requires admin approval or Stripe Connect KYC.
 *   Hosts control check-ins, so attendance alone cannot verify their identity.
 * - Public "Would join again" percentage + top vibe tags are derived strictly
 *   from check-in-gated EventFeedback rows.
 */
export async function getHostTrustSummary(hostId: string): Promise<HostTrustSummary | null> {
  const host = await prisma.host.findUnique({
    where: { id: hostId },
    select: {
      id: true,
      instagram: true,
      stravaUrl: true,
      isVerified: true,
      stripeChargesEnabled: true,
      events: {
        where: { status: 'PUBLISHED' },
        select: {
          id: true,
          startsAt: true,
          endsAt: true,
          rsvps: {
            where: {
              status: 'CONFIRMED',
              checkedInAt: { not: null },
            },
            select: { id: true },
          },
        },
      },
      feedbacks: {
        select: {
          wouldJoinAgain: true,
          vibeTags: true,
        },
      },
      safetyReports: {
        where: { status: 'OPEN' },
        select: { id: true },
      },
    },
  })

  if (!host) return null

  const sessionsHosted = host.events.length
  let completedSessionsWithCheckins = 0
  let totalCheckedIn = 0
  const now = new Date()
  for (const ev of host.events) {
    // Events without an end time finish two hours after their start.
    const completedAt = ev.endsAt ?? new Date(ev.startsAt.getTime() + 2 * 60 * 60 * 1000)
    if (completedAt > now) continue
    const count = ev.rsvps.length
    if (count > 0) completedSessionsWithCheckins++
    totalCheckedIn += count
  }

  const openSafetyReports = host.safetyReports.length
  const feedbackCount = host.feedbacks.length
  const positiveCount = host.feedbacks.filter((f) => f.wouldJoinAgain).length
  const wouldJoinAgainPct =
    feedbackCount > 0 ? Math.round((positiveCount / feedbackCount) * 100) : null

  const tagCounts = new Map<string, number>()
  for (const fb of host.feedbacks) {
    for (const tag of fb.vibeTags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1)
    }
  }
  const topVibeTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([slug, count]) => ({
      slug,
      label: getVibeTagLabel(slug),
      count,
    }))

  let verificationReason: HostVerificationReason = null
  if (host.isVerified) {
    verificationReason = 'admin'
  } else if (host.stripeChargesEnabled && openSafetyReports === 0) {
    verificationReason = 'stripe_kyc'
  }

  const isVerified = verificationReason !== null

  return {
    hostId: host.id,
    isVerified,
    verificationReason,
    verificationLabel: verificationReason ? VERIFICATION_LABELS[verificationReason] : null,
    instagram: host.instagram ?? null,
    stravaUrl: host.stravaUrl ?? null,
    stripeChargesEnabled: host.stripeChargesEnabled,
    sessionsHosted,
    completedSessionsWithCheckins,
    totalCheckedIn,
    feedbackCount,
    wouldJoinAgainPct,
    topVibeTags,
    openSafetyReports,
  }
}
