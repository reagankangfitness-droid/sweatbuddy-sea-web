import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Pencil, Plus } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { formatSgEventDateTime, formatSgd } from '@/lib/hosted-events'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import { HostLoginForm } from '@/components/host/HostLoginForm'
import { HostSignOutButton } from '@/components/host/HostSignOutButton'
import { DuplicateEventButton } from '@/components/host/DuplicateEventButton'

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
  searchParams: Promise<{ next?: string; error?: string }>
}

export default async function HostDashboardPage({ searchParams }: PageProps) {
  const [host, query] = await Promise.all([getCurrentHost(), searchParams])

  if (!host) {
    const safeNext = query.next?.startsWith('/host') ? query.next : '/host/new'
    return (
      <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
        <SiteHeader />

        <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-12 sm:px-6 sm:py-20">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-[28px]">
              Host sessions in one link
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
              RSVPs, pace groups, digital waivers, and instant checkout — zero app downloads for
              your crew.
            </p>
          </div>

          <HostLoginForm next={safeNext} variant="host" expiredError={query.error === 'expired'} />

          <div className="mt-6 flex items-center justify-between border-t border-[#E8E5DF] pt-5 text-xs text-[#6B665E]">
            <span>Want to try the studio first?</span>
            <Link
              href="/host/new"
              className="inline-flex items-center gap-1 font-medium text-[#0A0A0A] hover:underline underline-offset-4"
            >
              Design an event
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </main>

        <SiteFooter />
      </div>
    )
  }

  const now = new Date()
  const cutoff = new Date(now.getTime() - 3 * 60 * 60 * 1000)
  const events = await prisma.hostedEvent.findMany({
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
  })

  const upcomingEvents = events
    .filter((e) => e.startsAt >= cutoff)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
  const pastEvents = events.filter((e) => e.startsAt < cutoff)

  const totalConfirmed = events.reduce(
    (sum, ev) => sum + ev.rsvps.filter((r) => r.status === 'CONFIRMED').length,
    0,
  )
  const totalCheckedIn = events.reduce(
    (sum, ev) =>
      sum + ev.rsvps.filter((r) => r.status === 'CONFIRMED' && r.checkedInAt !== null).length,
    0,
  )
  const activeWaitlist = upcomingEvents.reduce(
    (sum, ev) => sum + ev.rsvps.filter((r) => r.status === 'WAITLISTED').length,
    0,
  )

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8 lg:pt-10">
        {/* Quiet Workspace Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-[-0.025em] text-[#0A0A0A]">
              {host.clubName || host.name || 'Host workspace'}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-xs text-[#6B665E]">
              <span>{host.email}</span>
              <span>·</span>
              <Link
                href="/me?tab=profile"
                className="text-[#0A0A0A] hover:underline underline-offset-4"
              >
                Account &amp; /h/ bio
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/host/new"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#262626]"
            >
              <Plus className="h-3.5 w-3.5" />
              New event
            </Link>
            <HostSignOutButton />
          </div>
        </div>

        {/* Stripe-Style Single Hairline Summary Strip */}
        <div className="mt-6 grid grid-cols-2 gap-y-3 border-y border-[#E8E5DF] py-4 sm:grid-cols-4">
          <div className="pr-4">
            <p className="text-xs text-[#6B665E]">Upcoming</p>
            <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-[-0.02em] text-[#0A0A0A]">
              {upcomingEvents.length}
            </p>
          </div>
          <div className="pr-4 sm:border-l sm:border-[#E8E5DF] sm:pl-5">
            <p className="text-xs text-[#6B665E]">Confirmed RSVPs</p>
            <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-[-0.02em] text-[#0A0A0A]">
              {totalConfirmed}
            </p>
          </div>
          <div className="pr-4 sm:border-l sm:border-[#E8E5DF] sm:pl-5">
            <p className="text-xs text-[#6B665E]">Checked in</p>
            <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-[-0.02em] text-[#0A0A0A]">
              {totalCheckedIn}
            </p>
          </div>
          <div className="sm:border-l sm:border-[#E8E5DF] sm:pl-5">
            <p className="text-xs text-[#6B665E]">Active waitlist</p>
            <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-[-0.02em] text-[#0A0A0A]">
              {activeWaitlist}
            </p>
          </div>
        </div>

        {events.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-[#DFDCD5] bg-white/60 px-6 py-14 text-center">
            <p className="text-sm font-semibold text-[#0A0A0A]">No hosted sessions yet</p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-[#6B665E]">
              Publish your first RSVP link with pace groups, waivers, and instant QR passes.
            </p>
            <Link
              href="/host/new"
              className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-4 text-xs font-medium text-white transition-colors hover:bg-[#262626]"
            >
              <Plus className="h-3.5 w-3.5" />
              Create first event
            </Link>
          </div>
        ) : (
          <div className="mt-7 space-y-7">
            {upcomingEvents.length > 0 && (
              <section>
                <h2 className="mb-2.5 text-xs font-medium text-[#6B665E]">
                  Upcoming ({upcomingEvents.length})
                </h2>
                <div className="divide-y divide-[#ECE9E2] overflow-hidden rounded-xl border border-[#E8E5DF] bg-white">
                  {upcomingEvents.map((event) => {
                    const { dateLabel, timeLabel } = formatSgEventDateTime(
                      event.startsAt,
                      event.endsAt,
                    )
                    const confirmedCount = event.rsvps.filter((r) => r.status === 'CONFIRMED').length
                    const checkedInCount = event.rsvps.filter(
                      (r) => r.status === 'CONFIRMED' && r.checkedInAt !== null,
                    ).length
                    const pendingCount = event.rsvps.filter(
                      (r) => r.status === 'PENDING_PAYMENT' && r.expiresAt && r.expiresAt > now,
                    ).length
                    const waitlistCount = event.rsvps.filter((r) => r.status === 'WAITLISTED').length

                    return (
                      <div
                        key={event.id}
                        className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[#FAF9F6]/60 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[#E8E5DF] bg-[#F5F3EE]">
                            <EventCoverVisual
                              coverImage={event.coverImage}
                              title={event.title}
                              category={event.category}
                              size="thumb"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/host/events/${event.id}`}
                                className="truncate text-sm font-semibold text-[#0A0A0A] hover:underline underline-offset-4"
                              >
                                {event.title}
                              </Link>
                              {event.status === 'CANCELLED' ? (
                                <span className="shrink-0 text-xs font-medium text-red-700">
                                  Cancelled
                                </span>
                              ) : event.listedOnMap ? (
                                <span
                                  title="Live on map"
                                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                                />
                              ) : null}
                            </div>

                            <p className="mt-0.5 truncate text-xs text-[#6B665E]">
                              {dateLabel} · {timeLabel} · {event.locationName} ·{' '}
                              {formatSgd(event.priceCents)}
                            </p>

                            <p className="mt-1 font-mono text-[11px] tabular-nums text-[#57534E]">
                              <strong className="font-semibold text-[#0A0A0A]">
                                {confirmedCount}
                              </strong>
                              {event.capacity ? `/${event.capacity}` : ''} going · {checkedInCount}{' '}
                              checked in
                              {waitlistCount > 0 ? ` · ${waitlistCount} waitlist` : ''}
                              {pendingCount > 0 ? ` · ${pendingCount} pending` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:pl-4">
                          <Link
                            href={`/e/${event.slug}`}
                            target="_blank"
                            title="Open public page"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2DFD9] bg-white text-[#57534E] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                          <Link
                            href={`/host/events/${event.id}/edit`}
                            title="Edit event"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2DFD9] bg-white text-[#57534E] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Link>
                          <DuplicateEventButton eventId={event.id} compact />
                          <Link
                            href={`/host/events/${event.id}`}
                            className="inline-flex h-8 items-center rounded-lg bg-[#0A0A0A] px-3 text-xs font-medium text-white transition-colors hover:bg-[#262626]"
                          >
                            Roster
                          </Link>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}

            {pastEvents.length > 0 && (
              <section>
                <h2 className="mb-2.5 text-xs font-medium text-[#6B665E]">
                  Past ({pastEvents.length})
                </h2>
                <div className="divide-y divide-[#ECE9E2] overflow-hidden rounded-xl border border-[#E8E5DF] bg-white">
                  {pastEvents.map((event) => {
                    const { dateLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
                    const confirmedCount = event.rsvps.filter((r) => r.status === 'CONFIRMED').length
                    const checkedInCount = event.rsvps.filter(
                      (r) => r.status === 'CONFIRMED' && r.checkedInAt !== null,
                    ).length

                    return (
                      <div
                        key={event.id}
                        className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-[#FAF9F6]/60 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                      >
                        <div className="min-w-0">
                          <Link
                            href={`/host/events/${event.id}`}
                            className="truncate text-sm font-medium text-[#0A0A0A] hover:underline underline-offset-4"
                          >
                            {event.title}
                          </Link>
                          <p className="mt-0.5 text-xs tabular-nums text-[#78736A]">
                            {dateLabel} · {event.locationName} · {confirmedCount} going ·{' '}
                            {checkedInCount} checked in
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <DuplicateEventButton eventId={event.id} compact />
                          <Link
                            href={`/host/events/${event.id}`}
                            className="inline-flex h-8 items-center rounded-lg border border-[#E2DFD9] bg-white px-3 text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A]"
                          >
                            Roster
                          </Link>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
