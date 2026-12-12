import { redirect } from 'next/navigation'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { getAllAdminCommunities } from '@/lib/directory'
import { prisma } from '@/lib/prisma'
import { AdminWorkspace } from '@/components/admin/AdminWorkspace'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    redirect('/admin/login')
  }

  const [communities, nominations, reports, safetyReports, hosts] = await Promise.all([
    getAllAdminCommunities(),
    prisma.communityNomination.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.directoryReport.findMany({
      where: { status: 'OPEN' },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.safetyReport
      .findMany({
        where: { status: 'OPEN' },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          hostedEvent: { select: { slug: true, title: true } },
          host: { select: { name: true, clubName: true, handle: true, email: true } },
        },
      })
      .catch(() => []),
    prisma.host
      .findMany({
        orderBy: { createdAt: 'desc' },
        take: 120,
        select: {
          id: true,
          email: true,
          name: true,
          clubName: true,
          handle: true,
          instagram: true,
          stravaUrl: true,
          isVerified: true,
          stripeChargesEnabled: true,
          createdAt: true,
          events: {
            where: { status: 'PUBLISHED' },
            select: {
              id: true,
              rsvps: {
                where: { status: 'CONFIRMED', checkedInAt: { not: null } },
                select: { id: true },
              },
            },
          },
          feedbacks: {
            select: { wouldJoinAgain: true },
          },
          safetyReports: {
            where: { status: 'OPEN' },
            select: { id: true },
          },
        },
      })
      .catch(() => []),
  ])

  const serializedNominations = nominations.map((item) => ({
    id: item.id,
    communityName: item.communityName,
    category: item.category ?? 'running',
    sourceUrl: item.sourceUrl,
    note: item.note ?? '',
    submitterName: item.submitterName ?? '',
    submitterEmail: item.submitterEmail ?? '',
    createdAt: item.createdAt.toISOString(),
  }))

  const serializedReports = reports.map((item) => ({
    id: item.id,
    communitySlug: item.communitySlug,
    communityName: item.communityName,
    issueType: item.issueType,
    details: item.details ?? '',
    reporterEmail: item.reporterEmail ?? '',
    createdAt: item.createdAt.toISOString(),
  }))

  const serializedSafetyReports = safetyReports.map((item) => ({
    id: item.id,
    targetLabel: item.targetLabel,
    reason: item.reason,
    details: item.details ?? '',
    reporterEmail: item.reporterEmail ?? '',
    status: item.status,
    eventSlug: item.hostedEvent?.slug ?? null,
    hostHandle: item.host?.handle ?? null,
    hostName: item.host?.clubName || item.host?.name || item.host?.email || null,
    createdAt: item.createdAt.toISOString(),
  }))

  const serializedHosts = hosts.map((h) => {
    const totalCheckedIn = h.events.reduce((sum, ev) => sum + ev.rsvps.length, 0)
    const feedbackCount = h.feedbacks.length
    const positiveCount = h.feedbacks.filter((f) => f.wouldJoinAgain).length
    return {
      id: h.id,
      email: h.email,
      displayName: h.clubName || h.name || h.email.split('@')[0],
      handle: h.handle,
      instagram: h.instagram,
      stravaUrl: h.stravaUrl,
      isVerified: h.isVerified,
      stripeChargesEnabled: h.stripeChargesEnabled,
      sessionsHosted: h.events.length,
      totalCheckedIn,
      feedbackCount,
      wouldJoinAgainPct:
        feedbackCount > 0 ? Math.round((positiveCount / feedbackCount) * 100) : null,
      openReports: h.safetyReports.length,
      createdAt: h.createdAt.toISOString(),
    }
  })

  return (
    <AdminWorkspace
      initialCommunities={communities}
      initialNominations={serializedNominations}
      initialReports={serializedReports}
      initialSafetyReports={serializedSafetyReports}
      initialHosts={serializedHosts}
    />
  )
}
