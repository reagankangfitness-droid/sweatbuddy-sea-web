import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { getHostTrustSummary } from '@/lib/host-trust'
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

        <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-12 sm:px-6 sm:py-20">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[#0A0A0A] sm:text-[28px]">
              Sign in to SweatBuddies
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
              Your QR passes, hosted rosters, and public <span className="font-mono text-xs">/h/</span>{' '}
              calendar — all under one email.
            </p>
          </div>

          <HostLoginForm next="/me" variant="account" expiredError={query.error === 'expired'} />

          <div className="mt-6 flex items-center justify-between border-t border-[#E8E5DF] pt-5 text-xs text-[#6B665E]">
            <Link
              href="/host/new"
              className="inline-flex items-center gap-1 font-medium text-[#0A0A0A] hover:underline underline-offset-4"
            >
              Design an event without signing in
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href="/saved" className="hover:text-[#0A0A0A] hover:underline underline-offset-4">
              Saved clubs
            </Link>
          </div>
        </main>

        <SiteFooter />
      </div>
    )
  }

  const [rsvpRows, hostedRows, hostTrust, blockedRows] = await Promise.all([
    prisma.eventRsvp.findMany({
      where: {
        email: { equals: account.email, mode: 'insensitive' },
        status: { in: ['CONFIRMED', 'OFFERED', 'WAITLISTED', 'PENDING_PAYMENT'] },
      },
      include: {
        feedback: {
          select: { id: true, wouldJoinAgain: true },
        },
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
    getHostTrustSummary(account.id).catch(() => null),
    prisma.hostBlockedAttendee
      .findMany({
        where: { hostId: account.id },
        orderBy: { createdAt: 'desc' },
        select: { id: true, email: true, name: true, reason: true, createdAt: true },
      })
      .catch(() => []),
  ])

  const tickets: MyTicketItem[] = rsvpRows.map((row) => ({
    id: row.id,
    ticketCode: row.ticketCode,
    status: row.status,
    amountCents: row.amountCents,
    goingSolo: row.goingSolo,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    checkedInAt: row.checkedInAt ? row.checkedInAt.toISOString() : null,
    hasFeedback: Boolean(row.feedback),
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

  const blockedAttendees = blockedRows.map((b) => ({
    id: b.id,
    email: b.email,
    name: b.name,
    reason: b.reason,
    createdAt: b.createdAt.toISOString(),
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

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8 lg:pt-10">
        <AccountHubClient
          initialProfile={account}
          hostTrust={hostTrust}
          initialBlockedAttendees={blockedAttendees}
          tickets={tickets}
          hostedEvents={hostedEvents}
          initialTab={initialTab}
        />
      </main>

      <SiteFooter />
    </div>
  )
}
