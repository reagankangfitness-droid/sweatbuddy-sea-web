import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getLatestSetupClub } from '@/lib/host-onboarding'
import { getCurrentHost } from '@/lib/host-auth'
import { formatSgEventDateTime, formatSgd } from '@/lib/hosted-events'
import { HostWorkspaceHeader } from '@/components/host/HostWorkspaceHeader'
import { HostSessions } from '@/components/host/HostSessions'
import { bookingCounts, sessionView, type HostSessionSummary } from '@/lib/host-session-summary'
import { HostLoginForm } from '@/components/host/HostLoginForm'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Host Workspace',
  description:
    'Create standalone RSVP & ticketing links for independent fitness communities with 1-tap liability waivers, instant checkout, and door check-in rosters.',
  alternates: {
    canonical: '/host',
  },
}

interface PageProps {
  searchParams: Promise<{ next?: string; error?: string; view?: string }>
}

export default async function HostDashboardPage({ searchParams }: PageProps) {
  const [host, query] = await Promise.all([getCurrentHost(), searchParams])

  if (!host) {
    const safeNext = query.next?.startsWith('/host')
      ? query.next
      : query.view === 'past'
        ? '/host?view=past'
        : '/host'
    return (
      <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
        <HostWorkspaceHeader />

        <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-12 sm:px-6 sm:py-20">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-[28px]">
              My sessions
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
              Sign in to manage your sessions, see who’s coming and check guests in.
            </p>
          </div>

          <HostLoginForm next={safeNext} variant="host" expiredError={query.error === 'expired'} />

          <div className="mt-6 flex items-center justify-between border-t border-[#E8E5DF] pt-5 text-xs text-[#6B665E]">
            <span>Want to try the studio first?</span>
            <Link
              href="/host/new"
              className="inline-flex items-center gap-1 font-medium text-[#0A0A0A] hover:underline underline-offset-4"
            >
              Create a session
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </main>
      </div>
    )
  }

  const now = new Date()
  const [events, latestClub] = await Promise.all([
    prisma.hostedEvent.findMany({
      where: { hostId: host.id },
      orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }],
      include: {
        rsvps: {
          select: {
            status: true,
            expiresAt: true,
            checkedInAt: true,
          },
        },
      },
    }),
    getLatestSetupClub(host.email).catch(() => null),
  ])

  const initialView = query.view === 'past' || query.view === 'cancelled' ? query.view : 'upcoming'
  const summaries = events.map((event): HostSessionSummary => {
    const view = sessionView(event, now)
    return {
      id: event.id,
      slug: event.slug,
      title: event.title,
      locationName: event.locationName,
      category: event.category,
      coverImage: event.coverImage,
      listedOnMap: event.listedOnMap,
      startsAt: event.startsAt.toISOString(),
      ...formatSgEventDateTime(event.startsAt, event.endsAt),
      priceLabel: formatSgd(event.priceCents),
      capacity: event.capacity && event.capacity > 0 ? event.capacity : null,
      view,
      ongoing: view === 'upcoming' && event.startsAt <= now,
      ...bookingCounts(event.rsvps, event.capacity, now),
    }
  })
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#0A0A0A]">
      <HostWorkspaceHeader host={host} />
      <main className="mx-auto w-full max-w-[640px] px-[5%] pb-16 pt-5 sm:px-6 sm:pt-8 lg:max-w-[1120px] lg:px-10 lg:pt-9">
        <HostSessions
          key={initialView}
          initialView={initialView}
          sessions={summaries}
          latestClub={latestClub}
        />
      </main>
    </div>
  )
}
