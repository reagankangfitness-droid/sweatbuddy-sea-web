import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Bookmark, Calendar, Plus, Ticket, User } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { HostLoginForm } from '@/components/host/HostLoginForm'
import {
  AccountHubClient,
  type MyHostedItem,
  type MyTicketItem,
} from '@/components/account/AccountHubClient'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'My SweatBuddies — Passes, Hosting & Profile',
  description:
    'Access your QR session passes, waitlist spots, hosted sessions, and public link-in-bio calendar page.',
}

interface PageProps {
  searchParams: Promise<{ tab?: string; error?: string }>
}

export default async function MyAccountHubPage({ searchParams }: PageProps) {
  const [account, query] = await Promise.all([getCurrentHost(), searchParams])

  if (!account) {
    return (
      <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
        <SiteHeader />

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-6 sm:px-6 lg:px-8 lg:pt-12">
          <div className="mb-6">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#524E47] transition-colors hover:text-[#0A0A0A]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Live Singapore Map
            </Link>
          </div>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start lg:gap-14">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#737373]">
                One SweatBuddies account
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-4xl">
                Your QR passes, hosted rosters &amp; public host link.
              </h1>
              <p className="mt-4 max-w-lg text-base leading-relaxed text-[#525252]">
                Sign in with a 1-tap email link — no password required. Every session you RSVP to
                or host under your email automatically appears in one clean hub.
              </p>

              <div className="mt-7 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-black/10 bg-[#F6F6F5]/70 p-4">
                  <Ticket className="h-4 w-4 text-[#0A0A0A]" />
                  <p className="mt-2 text-sm font-semibold text-[#0A0A0A]">My QR Passes</p>
                  <p className="mt-0.5 text-xs text-[#525252]">
                    Instant QR tickets, 15-min waitlist offers, and past sessions.
                  </p>
                </div>
                <div className="rounded-2xl border border-black/10 bg-[#F6F6F5]/70 p-4">
                  <Calendar className="h-4 w-4 text-[#0A0A0A]" />
                  <p className="mt-2 text-sm font-semibold text-[#0A0A0A]">Host Dashboard</p>
                  <p className="mt-0.5 text-xs text-[#525252]">
                    Manage rosters, live weather broadcasts, and 1-click weekly clones.
                  </p>
                </div>
                <div className="rounded-2xl border border-black/10 bg-[#F6F6F5]/70 p-4 sm:col-span-2">
                  <User className="h-4 w-4 text-[#0A0A0A]" />
                  <p className="mt-2 text-sm font-semibold text-[#0A0A0A]">
                    Your /h/ Link-in-Bio Calendar
                  </p>
                  <p className="mt-0.5 text-xs text-[#525252]">
                    One clean URL showing your crew bio, Instagram, and all upcoming sessions.
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href="/host/new"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-white hover:bg-[#262626]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Design an event first
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/saved"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  Saved clubs
                </Link>
              </div>
            </div>

            <HostLoginForm next="/me" expiredError={query.error === 'expired'} />
          </div>
        </main>

        <SiteFooter />
      </div>
    )
  }

  const [rsvpRows, hostedRows] = await Promise.all([
    prisma.eventRsvp.findMany({
      where: {
        email: { equals: account.email, mode: 'insensitive' },
        status: { in: ['CONFIRMED', 'OFFERED', 'WAITLISTED', 'PENDING_PAYMENT'] },
      },
      include: {
        hostedEvent: {
          include: {
            host: { select: { name: true, clubName: true } },
          },
        },
      },
      orderBy: [{ hostedEvent: { startsAt: 'asc' } }],
      take: 60,
    }),
    prisma.hostedEvent.findMany({
      where: { hostId: account.id },
      orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }],
      include: {
        rsvps: {
          select: { status: true, checkedInAt: true },
        },
      },
      take: 60,
    }),
  ])

  const tickets: MyTicketItem[] = rsvpRows.map((row) => ({
    id: row.id,
    ticketCode: row.ticketCode,
    status: row.status,
    amountCents: row.amountCents,
    goingSolo: row.goingSolo,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    checkedInAt: row.checkedInAt ? row.checkedInAt.toISOString() : null,
    event: {
      id: row.hostedEvent.id,
      slug: row.hostedEvent.slug,
      title: row.hostedEvent.title,
      category: row.hostedEvent.category,
      startsAt: row.hostedEvent.startsAt.toISOString(),
      endsAt: row.hostedEvent.endsAt ? row.hostedEvent.endsAt.toISOString() : null,
      locationName: row.hostedEvent.locationName,
      coverImage: row.hostedEvent.coverImage,
      status: row.hostedEvent.status,
      hostName:
        row.hostedEvent.host.clubName || row.hostedEvent.host.name || 'Community Host',
    },
  }))

  const hostedEvents: MyHostedItem[] = hostedRows.map((event) => ({
    id: event.id,
    slug: event.slug,
    title: event.title,
    category: event.category,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt ? event.endsAt.toISOString() : null,
    locationName: event.locationName,
    coverImage: event.coverImage,
    listedOnMap: event.listedOnMap,
    capacity: event.capacity,
    priceCents: event.priceCents,
    status: event.status,
    confirmedCount: event.rsvps.filter((r) => r.status === 'CONFIRMED').length,
    checkedInCount: event.rsvps.filter((r) => r.status === 'CONFIRMED' && r.checkedInAt !== null)
      .length,
    waitlistCount: event.rsvps.filter((r) => r.status === 'WAITLISTED').length,
  }))

  const initialTab =
    query.tab === 'hosting' || query.tab === 'profile' ? query.tab : 'going'

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8 lg:pt-12">
        <AccountHubClient
          initialProfile={account}
          tickets={tickets}
          hostedEvents={hostedEvents}
          initialTab={initialTab}
        />
      </main>

      <SiteFooter />
    </div>
  )
}
