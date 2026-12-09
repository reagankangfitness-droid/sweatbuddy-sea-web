import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { HostLoginForm } from '@/components/host/HostLoginForm'
import { CreateHostedEventForm } from '@/components/host/CreateHostedEventForm'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'New Event — SweatBuddies Host',
  description: 'Publish a standalone RSVP & waiver event link in 60 seconds.',
}

function getDefaultSgDate(): string {
  // Default to tomorrow in Asia/Singapore (YYYY-MM-DD)
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Singapore',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(tomorrow)
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const month = parts.find((p) => p.type === 'month')?.value ?? '01'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${year}-${month}-${day}`
}

export default async function HostNewEventPage() {
  const host = await getCurrentHost()

  if (!host) {
    return (
      <div className="flex min-h-screen flex-col text-[#0A0A0A]">
        <SiteHeader />

        <main className="mx-auto w-full max-w-lg flex-1 px-4 pb-20 pt-10 sm:px-6 lg:pt-16">
          <div className="mb-6">
            <Link
              href="/host"
              className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:text-[#0038FF]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to host overview
            </Link>
          </div>
          <HostLoginForm next="/host/new" />
        </main>

        <SiteFooter />
      </div>
    )
  }

  const communities = await prisma.community
    .findMany({
      where: { isActive: true, moderationStatus: 'LIVE' },
      select: { slug: true, name: true },
      orderBy: { name: 'asc' },
      take: 250,
    })
    .catch(() => [])

  return (
    <div className="flex min-h-screen flex-col text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8 lg:pt-12">
        <div className="mb-6 flex items-center justify-between gap-4 border-b border-black/20 pb-3">
          <Link
            href="/host"
            className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:text-[#0038FF]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Your events
          </Link>
          <span className="font-mono text-[11px] text-[#525252]">{host.email}</span>
        </div>

        <div className="mb-6">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#525252]">
            {'// 60-SECOND SETUP'}
          </p>
          <h1 className="mt-1.5 text-3xl font-bold uppercase tracking-[-0.03em] text-[#0A0A0A]">
            Create a hosted session
          </h1>
          <p className="mt-2 text-sm text-[#404040]">
            Publish an instant mobile RSVP page with 1-tap liability waivers, auto-waitlist
            backfill, QR bib passes, and optional SGD PayNow/Card checkout.
          </p>
        </div>

        <CreateHostedEventForm communities={communities} defaultDate={getDefaultSgDate()} />
      </main>

      <SiteFooter />
    </div>
  )
}
