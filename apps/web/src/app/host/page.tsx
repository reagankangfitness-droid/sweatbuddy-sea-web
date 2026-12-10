import type { Metadata } from 'next'
import Link from 'next/link'
import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  MapPin,
  Pencil,
  Plus,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCategoryLabel } from '@/lib/directory-constants'
import { getCurrentHost } from '@/lib/host-auth'
import { formatSgEventDateTime, formatSgd } from '@/lib/hosted-events'
import { getDefaultCoverForCategory } from '@/lib/sg-spots'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { HostLoginForm } from '@/components/host/HostLoginForm'
import { HostSignOutButton } from '@/components/host/HostSignOutButton'
import { DuplicateEventButton } from '@/components/host/DuplicateEventButton'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Host a Session — SweatBuddies Singapore',
  description:
    'Create standalone RSVP & ticketing links for Singapore fitness communities with 1-tap liability waivers, PayNow/Card checkout, and door check-in rosters.',
}

interface PageProps {
  searchParams: Promise<{ next?: string; error?: string }>
}

export default async function HostDashboardPage({ searchParams }: PageProps) {
  const [host, query] = await Promise.all([getCurrentHost(), searchParams])

  if (!host) {
    const safeNext = query.next?.startsWith('/host') ? query.next : '/host/new'
    return (
      <div className="flex min-h-screen flex-col bg-white text-[#0A0A0A]">
        <SiteHeader />

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8 lg:pt-14">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start lg:gap-14">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#737373]">
                SweatBuddies for hosts
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-4xl">
                Run RSVPs, waivers &amp; PayNow in one link.
              </h1>
              <p className="mt-4 max-w-lg text-base leading-relaxed text-[#525252]">
                Built for Singapore&apos;s independent run clubs, racquet mixers, mat Pilates
                hosts, and outdoor sweat crews. Design your session now — no sign-in wall — and
                publish straight onto the Live Singapore Map.
              </p>

              <div className="mt-6">
                <Link
                  href="/host/new"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0A0A0A] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#262626]"
                >
                  <Plus className="h-4 w-4" />
                  Design an event now (no sign-in needed)
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="mt-8 space-y-4">
                <div className="flex items-start gap-3.5 rounded-2xl border border-black/10 bg-[#F6F6F5]/70 p-4">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0A0A0A]" />
                  <div>
                    <p className="text-sm font-semibold text-[#0A0A0A]">
                      1-tap liability waivers built in
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#525252]">
                      Every guest accepts your waiver before confirming. Timestamped automatically
                      in your CSV export.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 rounded-2xl border border-black/10 bg-[#F6F6F5]/70 p-4">
                  <Ticket className="mt-0.5 h-5 w-5 shrink-0 text-[#0A0A0A]" />
                  <div>
                    <p className="text-sm font-semibold text-[#0A0A0A]">
                      Free RSVPs or paid tickets (Card + PayNow)
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#525252]">
                      Strict capacity caps prevent overselling, with instant QR tickets and .ics
                      calendar passes.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 rounded-2xl border border-black/10 bg-[#F6F6F5]/70 p-4">
                  <Users className="mt-0.5 h-5 w-5 shrink-0 text-[#0A0A0A]" />
                  <div>
                    <p className="text-sm font-semibold text-[#0A0A0A]">
                      Fast door check-in on mobile
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#525252]">
                      Search attendees by name or ticket code and tap to check them in—no app
                      download required.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <HostLoginForm next={safeNext} expiredError={query.error === 'expired'} />
          </div>
        </main>

        <SiteFooter />
      </div>
    )
  }

  const now = new Date()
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

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8 lg:pt-12">
        <div className="flex flex-col gap-4 border-b border-black/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#737373]">
              Host workspace
            </p>
            <h1 className="mt-1.5 text-3xl font-semibold tracking-[-0.03em] text-[#0A0A0A]">
              {host.clubName || host.name || 'Your hosted sessions'}
            </h1>
            <p className="mt-1 text-sm text-[#525252]">{host.email}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/host/new"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#262626]"
            >
              <Plus className="h-4 w-4" />
              New event
            </Link>
            <HostSignOutButton />
          </div>
        </div>

        {events.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-black/15 bg-[#F6F6F5]/60 px-6 py-14 text-center">
            <p className="text-base font-semibold text-[#0A0A0A]">
              You haven&apos;t published a session yet
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#525252]">
              Create your first standalone RSVP &amp; waiver link in under a minute.
            </p>
            <Link
              href="/host/new"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#0A0A0A] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#262626]"
            >
              <Plus className="h-4 w-4" />
              Create first event
            </Link>
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            {events.map((event) => {
              const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
              const confirmedCount = event.rsvps.filter((r) => r.status === 'CONFIRMED').length
              const checkedInCount = event.rsvps.filter(
                (r) => r.status === 'CONFIRMED' && r.checkedInAt !== null,
              ).length
              const pendingCount = event.rsvps.filter(
                (r) => r.status === 'PENDING_PAYMENT' && r.expiresAt && r.expiresAt > now,
              ).length
              const waitlistCount = event.rsvps.filter((r) => r.status === 'WAITLISTED').length
              const isPast = event.startsAt < now
              const coverSrc = event.coverImage || getDefaultCoverForCategory(event.category)

              return (
                <div
                  key={event.id}
                  className="flex flex-col gap-4 rounded-2xl border border-black/10 bg-white p-4 transition-colors hover:border-black/25 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                >
                  <div className="flex min-w-0 items-start gap-4">
                    <div className="hidden h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-black/10 bg-[#F6F6F5] sm:block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={coverSrc}
                        alt={event.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#0A0A0A] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
                          {getCategoryLabel(event.category)}
                        </span>
                        <span className="rounded-full bg-[#F6F6F5] px-2.5 py-0.5 text-xs font-semibold text-[#0A0A0A]">
                          {formatSgd(event.priceCents)}
                        </span>
                        {event.listedOnMap && !isPast && event.status === 'PUBLISHED' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Live SG Map
                          </span>
                        )}
                        {event.status === 'CANCELLED' && (
                          <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-red-700">
                            Cancelled
                          </span>
                        )}
                        {isPast && (
                          <span className="rounded-full border border-black/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#737373]">
                            Past
                          </span>
                        )}
                      </div>

                      <h2 className="mt-2 text-lg font-semibold tracking-[-0.02em] text-[#0A0A0A]">
                        {event.title}
                      </h2>

                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#525252]">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#737373]" />
                          {dateLabel} · {timeLabel}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#737373]" />
                          {event.locationName}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-3 font-mono text-xs text-[#404040]">
                        <span>
                          <strong className="text-[#0A0A0A]">{confirmedCount}</strong>
                          {event.capacity ? ` / ${event.capacity}` : ''} confirmed
                        </span>
                        <span>·</span>
                        <span>
                          <strong className="text-[#0A0A0A]">{checkedInCount}</strong> checked in
                        </span>
                        {waitlistCount > 0 && (
                          <>
                            <span>·</span>
                            <span>
                              <strong className="text-[#0A0A0A]">{waitlistCount}</strong> waitlisted
                            </span>
                          </>
                        )}
                        {pendingCount > 0 && (
                          <>
                            <span>·</span>
                            <span>{pendingCount} pending</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      href={`/host/events/${event.id}`}
                      className="inline-flex h-9 items-center justify-center rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#262626]"
                    >
                      Open roster
                    </Link>
                    <Link
                      href={`/host/events/${event.id}/edit`}
                      className="inline-flex h-9 items-center gap-1 rounded-full border border-black/15 bg-white px-3 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                    <DuplicateEventButton eventId={event.id} compact />
                    <Link
                      href={`/e/${event.slug}`}
                      target="_blank"
                      className="inline-flex h-9 items-center gap-1 rounded-full border border-black/15 bg-white px-3 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
                    >
                      View
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
