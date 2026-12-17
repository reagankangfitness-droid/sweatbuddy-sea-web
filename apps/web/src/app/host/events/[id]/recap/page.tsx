import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { HostWorkspaceHeader } from '@/components/host/HostWorkspaceHeader'
import { HostSessionRecap } from '@/components/host/HostSessionRecap'
import { getCurrentHost } from '@/lib/host-auth'
import { getHostRecapStats } from '@/lib/host-recap'
import { canShowRecap, hasRecapPhoto } from '@/lib/recap-photo'
import { getHostRecapNext } from '@/lib/recap-next'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Session recap',
  robots: { index: false, follow: false },
}

export default async function RecapPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, host] = await Promise.all([params, getCurrentHost()])
  const roster = '/host/events/' + encodeURIComponent(id)
  if (!host) redirect('/host?next=' + encodeURIComponent(roster + '/recap'))

  const event = await prisma.hostedEvent.findFirst({
    where: { id, hostId: host.id },
    select: {
      id: true,
      hostId: true,
      startsAt: true,
      endsAt: true,
      title: true,
      locationName: true,
      status: true,
      coverImage: true,
      category: true,
      communitySlug: true,
      seriesId: true,
      // Keep personal contact details out of the recap while excluding the host's own check-in.
      _count: {
        select: {
          rsvps: {
            where: {
              status: 'CONFIRMED',
              checkedInAt: { not: null, lte: new Date() },
              NOT: { email: { equals: host.email.trim(), mode: 'insensitive' } },
            },
          },
        },
      },
    },
  })
  if (!event) notFound()
  if (!canShowRecap(event)) redirect(roster)

  const [stats, hasPhoto, next] = await Promise.all([
    getHostRecapStats(event.id),
    hasRecapPhoto(event.id),
    getHostRecapNext(event).catch(() => null),
  ])
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#11120F]">
      <HostWorkspaceHeader host={host} pastSessions />
      <HostSessionRecap
        passportEligible={event._count.rsvps > 0}
        event={event}
        stats={stats}
        hasPhoto={hasPhoto}
        next={next}
      />
    </div>
  )
}
