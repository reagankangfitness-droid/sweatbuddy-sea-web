import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { getMyPasses } from '@/lib/my-passes'
import { getAppBaseUrl } from '@/lib/hosted-events'
import { getHostTrustSummary } from '@/lib/host-trust'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { HostLoginForm } from '@/components/host/HostLoginForm'
import { AccountHubClient, type MyHostedItem } from '@/components/account/AccountHubClient'
import { PassHeader } from '@/components/account/PassHeader'
import { MyPasses } from '@/components/account/MyPasses'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'My passes',
  description: 'Open a QR pass, check your waitlist position or look back at past sessions.',
  robots: { index: false, follow: false },
}

interface PageProps {
  searchParams: Promise<{ tab?: string; error?: string; view?: string }>
}

export default async function MyAccountHubPage({ searchParams }: PageProps) {
  const [account, query] = await Promise.all([getCurrentHost(), searchParams])
  const view = query.view === 'history' || query.view === 'waitlist' ? query.view : 'upcoming'
  const settings = query.tab === 'hosting' || query.tab === 'profile'
  if (!account) {
    const next = settings
      ? '/me?tab=' + query.tab
      : view === 'upcoming'
        ? '/me'
        : '/me?view=' + view
    return (
      <div className="min-h-dvh bg-[#FAF9F6] text-[#10110F]">
        <PassHeader />
        <main className="mx-auto grid max-w-[510px] items-center gap-7 px-[5%] py-7 sm:px-6 md:min-h-[calc(100dvh-72px)] md:max-w-[1120px] md:grid-cols-[1.08fr_1fr] md:gap-12 md:px-[5%] lg:gap-20">
          <div className="relative aspect-[1.95] overflow-hidden rounded-[24px] md:aspect-[0.85]">
            <Image
              src="/images/hero/run-club.jpg"
              alt=""
              priority
              fill
              sizes="(min-width: 768px) 450px, 92vw"
              className="object-cover object-[52%_35%]"
            />
          </div>
          <div>
            <h1 className="text-[clamp(36px,9.5vw,54px)] font-semibold leading-[1.04] tracking-[-0.055em]">
              {settings ? 'Sign in' : 'My passes'}
            </h1>
            <p className="mt-3 text-balance text-base leading-relaxed text-[#54554F]">
              {settings
                ? 'Use your account email to open your profile and hosted sessions.'
                : 'Enter the email you booked with to see your QR passes, waitlist and past sessions.'}
            </p>
            <HostLoginForm next={next} variant="passes" expiredError={query.error === 'expired'} />
            <div className="mt-7 flex flex-wrap justify-between gap-3 border-t border-black/10 pt-4 text-[14px] font-medium">
              <Link
                href="/map"
                className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
              >
                Find a session
              </Link>
              <Link
                href="/host/new"
                className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
              >
                Host a session
              </Link>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (query.tab !== 'hosting' && query.tab !== 'profile') {
    const now = new Date()
    const tickets = await getMyPasses(account.email, now)
    return (
      <div className="min-h-dvh bg-[#FAF9F6] text-[#10110F]">
        <PassHeader account={account} />
        <MyPasses
          tickets={tickets}
          serverNowMs={now.getTime()}
          qrOrigin={getAppBaseUrl()}
          initialView={view}
        />
      </div>
    )
  }

  const [hostedRows, hostTrust, blockedRows] = await Promise.all([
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

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
      <PassHeader account={account} />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8 lg:pt-10">
        <AccountHubClient
          initialProfile={account}
          hostTrust={hostTrust}
          initialBlockedAttendees={blockedAttendees}
          hostedEvents={hostedEvents}
          initialTab={query.tab}
        />
      </main>

      <SiteFooter />
    </div>
  )
}
