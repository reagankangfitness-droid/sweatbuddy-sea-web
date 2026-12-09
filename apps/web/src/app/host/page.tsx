import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowUpRight, Calendar, MapPin, Plus, ShieldCheck, Ticket, Users } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCategoryLabel } from '@/lib/directory-constants'
import { getCurrentHost } from '@/lib/host-auth'
import { formatSgEventDateTime, formatSgd } from '@/lib/hosted-events'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { HostLoginForm } from '@/components/host/HostLoginForm'
import { HostSignOutButton } from '@/components/host/HostSignOutButton'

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
      <div className="flex min-h-screen flex-col text-[#0A0A0A]">
        <SiteHeader />

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8 lg:pt-14">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start lg:gap-12">
            <div>
              <p className="inline-block rounded-[2px] border border-[#0A0A0A] bg-[#CCFF00] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#0A0A0A] shadow-[2px_2px_0_#0A0A0A]">
                SWEATBUDDIES // HOST UTILITY
              </p>
              <h1 className="mt-4 text-3xl font-bold uppercase tracking-[-0.03em] text-[#0A0A0A] sm:text-4xl">
                Run RSVPs, waivers &amp; PayNow in one link.
              </h1>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#404040] sm:text-base">
                Built for Singapore&apos;s independent run clubs, racquet mixers, mat Pilates
                hosts, and outdoor sweat crews. Publish a standalone session link in 60 seconds and
                drop it straight into WhatsApp, Telegram, or Instagram.
              </p>

              <div className="mt-8 space-y-3.5">
                <div className="zine-box flex items-start gap-3.5 p-4">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0A0A0A]" />
                  <div>
                    <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A]">
                      1-tap liability waivers built in
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#525252]">
                      Every guest accepts your waiver before confirming. Timestamped automatically
                      in your CSV export.
                    </p>
                  </div>
                </div>

                <div className="zine-box flex items-start gap-3.5 p-4">
                  <Ticket className="mt-0.5 h-5 w-5 shrink-0 text-[#0A0A0A]" />
                  <div>
                    <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A]">
                      Auto-waitlist + Card &amp; PayNow (SGD)
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#525252]">
                      Strict capacity caps with automatic FIFO backfill, 15-minute checkout holds,
                      and collectible QR bib passes.
                    </p>
                  </div>
                </div>

                <div className="zine-box flex items-start gap-3.5 p-4">
                  <Users className="mt-0.5 h-5 w-5 shrink-0 text-[#0A0A0A]" />
                  <div>
                    <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A]">
                      Fast door check-in on mobile
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#525252]">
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
    <div className="flex min-h-screen flex-col text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8 lg:pt-12">
        <div className="flex flex-col gap-4 border-b-2 border-[#0A0A0A] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#525252]">
              {'// HOST CONSOLE'}
            </p>
            <h1 className="mt-1.5 text-3xl font-bold uppercase tracking-[-0.03em] text-[#0A0A0A]">
              {host.clubName || host.name || 'Your hosted sessions'}
            </h1>
            <p className="mt-1 font-mono text-xs text-[#525252]">{host.email}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/host/new"
              className="zine-btn inline-flex h-10 items-center gap-1.5 bg-[#CCFF00] px-4 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#CCFF00]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              New event
            </Link>
            <HostSignOutButton />
          </div>
        </div>

        {events.length === 0 ? (
          <div className="zine-box mt-10 px-6 py-14 text-center">
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#525252]">
              [0 SESSIONS PUBLISHED]
            </p>
            <p className="mt-2 text-lg font-bold text-[#0A0A0A]">
              You haven&apos;t published a session yet
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#525252]">
              Create your first standalone RSVP, waiver &amp; auto-waitlist link in under a minute.
            </p>
            <Link
              href="/host/new"
              className="zine-btn mt-6 inline-flex h-11 items-center gap-2 bg-[#CCFF00] px-6 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#CCFF00]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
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

              return (
                <div
                  key={event.id}
                  className="zine-box flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-[2px] border border-[#0A0A0A] bg-[#0A0A0A] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#CCFF00]">
                        [{getCategoryLabel(event.category)}]
                      </span>
                      <span className="rounded-[2px] border border-[#0A0A0A] bg-[#CCFF00] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0A0A0A]">
                        {formatSgd(event.priceCents)}
                      </span>
                      {isPast && (
                        <span className="rounded-[2px] border border-black/25 bg-[#EBEAE4] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#525252]">
                          PAST
                        </span>
                      )}
                    </div>

                    <h2 className="mt-2.5 text-lg font-bold tracking-[-0.02em] text-[#0A0A0A]">
                      {event.title}
                    </h2>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-[#525252]">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#0A0A0A]" />
                        {dateLabel} · {timeLabel}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#0A0A0A]" />
                        {event.locationName}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-xs text-[#404040]">
                      <span>
                        <strong className="text-[#0A0A0A]">{confirmedCount}</strong>
                        {event.capacity ? `/${event.capacity}` : ''} CONFIRMED
                      </span>
                      <span>{'//'}</span>
                      <span>
                        <strong className="text-[#0A0A0A]">{checkedInCount}</strong> CHECKED IN
                      </span>
                      {waitlistCount > 0 && (
                        <>
                          <span>{'//'}</span>
                          <span className="bg-[#CCFF00] px-1.5 py-0.5 font-bold text-[#0A0A0A]">
                            {waitlistCount} WAITLISTED
                          </span>
                        </>
                      )}
                      {pendingCount > 0 && (
                        <>
                          <span>{'//'}</span>
                          <span>{pendingCount} PENDING</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      href={`/host/events/${event.id}`}
                      className="zine-btn inline-flex h-10 items-center justify-center bg-[#0A0A0A] px-4 font-mono text-xs font-bold uppercase tracking-wider text-[#CCFF00]"
                    >
                      Open roster
                    </Link>
                    <Link
                      href={`/e/${event.slug}`}
                      target="_blank"
                      className="zine-btn inline-flex h-10 items-center gap-1 bg-white px-4 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#CCFF00]"
                    >
                      Public link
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
