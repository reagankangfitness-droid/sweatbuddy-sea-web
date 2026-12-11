import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { extractSgDateAndTimes, parseEventGroupBuckets } from '@/lib/hosted-events'
import { getDefaultCoverForCategory } from '@/lib/sg-spots'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { LumaEventComposer } from '@/components/host/LumaEventComposer'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Edit Session — SweatBuddies Host',
}

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function HostEditEventPage({ params }: PageProps) {
  const [{ id }, host] = await Promise.all([params, getCurrentHost()])

  if (!host) {
    redirect(`/host?next=${encodeURIComponent(`/host/events/${id}/edit`)}`)
  }

  const [event, communities] = await Promise.all([
    prisma.hostedEvent.findUnique({ where: { id } }),
    prisma.community
      .findMany({
        where: { isActive: true, moderationStatus: 'LIVE' },
        select: { slug: true, name: true },
        orderBy: { name: 'asc' },
        take: 250,
      })
      .catch(() => []),
  ])

  if (!event || event.hostId !== host.id) {
    notFound()
  }

  const { date, startTime, endTime } = extractSgDateAndTimes(event.startsAt, event.endsAt)

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-7 sm:px-6 lg:px-8 lg:pt-10">
        <div className="mb-7 flex items-center justify-between gap-4">
          <Link
            href={`/host/events/${event.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#525252] transition-colors hover:text-[#0A0A0A]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to roster
          </Link>
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#737373]">
            Editing · /e/{event.slug}
          </span>
        </div>

        <LumaEventComposer
          mode="edit"
          host={host}
          communities={communities}
          initialValues={{
            id: event.id,
            slug: event.slug,
            title: event.title,
            description: event.description ?? '',
            category: event.category,
            communitySlug: event.communitySlug ?? '',
            date,
            startTime,
            endTime,
            locationName: event.locationName,
            locationUrl: event.locationUrl ?? '',
            routeUrl: event.routeUrl ?? '',
            latitude: event.latitude,
            longitude: event.longitude,
            coverImage: event.coverImage ?? getDefaultCoverForCategory(event.category),
            listedOnMap: event.listedOnMap,
            sweatTags: event.sweatTags,
            paceOrLevel: event.paceOrLevel ?? '',
            wetWeatherPlan: event.wetWeatherPlan ?? '',
            soloFriendly: event.soloFriendly,
            requireEmergencyContact: event.requireEmergencyContact,
            cancelCutoffHours: event.cancelCutoffHours,
            groupBuckets: parseEventGroupBuckets(event.groupBuckets),
            capacity: event.capacity === null ? '' : String(event.capacity),
            priceDollars: event.priceCents > 0 ? String(event.priceCents / 100) : '0',
            waiverText: event.waiverText,
            status: event.status === 'CANCELLED' ? 'CANCELLED' : 'PUBLISHED',
          }}
        />
      </main>

      <SiteFooter />
    </div>
  )
}
