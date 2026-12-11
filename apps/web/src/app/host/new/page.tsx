import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { DEFAULT_WAIVER_TEXT } from '@/lib/hosted-events'
import { getDefaultCoverForCategory } from '@/lib/sg-spots'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { LumaEventComposer } from '@/components/host/LumaEventComposer'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Create Session — SweatBuddies Host',
  description:
    'Design and publish a Singapore fitness session with 1-tap waivers, PayNow/Card tickets, and automatic Live Map listing.',
}

function getDefaultSgDate(): string {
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

interface PageProps {
  searchParams: Promise<{ autopublish?: string }>
}

export default async function HostNewEventPage({ searchParams }: PageProps) {
  const [host, query, communities] = await Promise.all([
    getCurrentHost(),
    searchParams,
    prisma.community
      .findMany({
        where: { isActive: true, moderationStatus: 'LIVE' },
        select: { slug: true, name: true },
        orderBy: { name: 'asc' },
        take: 250,
      })
      .catch(() => []),
  ])

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-7 sm:px-6 lg:px-8 lg:pt-10">
        <div className="mb-7 flex items-center justify-between gap-4">
          <Link
            href={host ? '/host' : '/'}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#525252] transition-colors hover:text-[#0A0A0A]"
          >
            <ArrowLeft className="h-4 w-4" />
            {host ? 'Your hosted sessions' : 'Back to Live SG Map'}
          </Link>
          {host ? (
            <span className="font-mono text-[11px] text-[#737373]">{host.email}</span>
          ) : (
            <Link
              href="/host"
              className="text-xs font-semibold text-[#525252] underline underline-offset-4 hover:text-[#0A0A0A]"
            >
              Already a host? Sign in
            </Link>
          )}
        </div>

        <LumaEventComposer
          mode="create"
          host={host}
          communities={communities}
          autoPublish={query.autopublish === '1'}
          initialValues={{
            title: '',
            description: '',
            category: 'running',
            communitySlug: '',
            date: getDefaultSgDate(),
            startTime: '07:30',
            endTime: '09:00',
            locationName: '',
            locationUrl: '',
            latitude: null,
            longitude: null,
            coverImage: getDefaultCoverForCategory('running'),
            listedOnMap: true,
            sweatTags: [],
            paceOrLevel: '',
            wetWeatherPlan: '',
            soloFriendly: true,
            capacity: '25',
            priceDollars: '0',
            waiverText: DEFAULT_WAIVER_TEXT,
          }}
        />
      </main>

      <SiteFooter />
    </div>
  )
}
