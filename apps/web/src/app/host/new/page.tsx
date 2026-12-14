import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCommunityBySlug } from '@/lib/directory'
import { getCurrentHost } from '@/lib/host-auth'
import { DEFAULT_WAIVER_TEXT } from '@/lib/hosted-events'
import { getDefaultCoverForCategory } from '@/lib/sg-spots'
import { SiteHeader } from '@/components/directory/SiteHeader'
import { SiteFooter } from '@/components/directory/SiteFooter'
import { LumaEventComposer } from '@/components/host/LumaEventComposer'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Create Session',
  description:
    'Design and publish a fitness session with 1-tap waivers, instant checkout, and automatic Live Map listing.',
  alternates: {
    canonical: '/host/new',
  },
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
  searchParams: Promise<{ autopublish?: string; vibe?: string; category?: string; club?: string }>
}

const VIBE_PRESETS: Record<
  string,
  { category: string; paceOrLevel?: string; sweatTags: string[]; capacity: string }
> = {
  run: {
    category: 'running',
    paceOrLevel: 'All paces · No-drop',
    sweatTags: ['Coffee after'],
    capacity: '30',
  },
  racquet: {
    category: 'racquet-sports',
    paceOrLevel: 'Beginner – Intermediate',
    sweatTags: ['Rackets provided'],
    capacity: '12',
  },
  pilates: {
    category: 'pilates',
    paceOrLevel: 'All levels',
    sweatTags: ['BYO mat'],
    capacity: '20',
  },
  plunge: {
    category: 'social-fitness',
    paceOrLevel: 'All levels',
    sweatTags: ['Cold plunge', 'Water refill'],
    capacity: '16',
  },
  sweat: {
    category: 'social-fitness',
    paceOrLevel: 'All levels',
    sweatTags: ['Coffee after'],
    capacity: '25',
  },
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

  const linkedClub = query.club ? await getCommunityBySlug(query.club).catch(() => null) : null
  const preset = query.vibe ? VIBE_PRESETS[query.vibe.toLowerCase()] : undefined
  const initialCategory = linkedClub?.category || preset?.category || query.category || 'running'
  const initialCover =
    linkedClub?.coverImage || getDefaultCoverForCategory(initialCategory)

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0A0A0A]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-7 sm:px-6 lg:px-8 lg:pt-10">
        <div className="mb-7 flex items-center justify-between gap-4">
          <Link
            href={host ? '/host' : '/map'}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#525252] transition-colors hover:text-[#0A0A0A]"
          >
            <ArrowLeft className="h-4 w-4" />
            {host ? 'Your hosted sessions' : 'Back to Live Map'}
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

        {linkedClub && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/10 bg-[#0A0A0A] px-4 py-3 text-xs text-white">
            <p>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#F4EB7A]">
                Club pre-fill ·{' '}
              </span>
              Hosting for <span className="font-semibold">{linkedClub.name}</span> — your area,
              category &amp; live map pin are ready.
            </p>
            <Link
              href={`/communities/${linkedClub.slug}`}
              className="text-[11px] font-semibold text-[#F4EB7A] underline underline-offset-4 hover:opacity-80"
            >
              View club page
            </Link>
          </div>
        )}

        <LumaEventComposer
          mode="create"
          host={host}
          communities={communities}
          autoPublish={query.autopublish === '1'}
          initialValues={{
            title: '',
            description: '',
            category: initialCategory,
            communitySlug: linkedClub?.slug ?? '',
            date: getDefaultSgDate(),
            startTime: '07:30',
            endTime: '09:00',
            locationName: linkedClub ? linkedClub.meetingPoint || linkedClub.usualArea : '',
            locationUrl: '',
            latitude: linkedClub ? linkedClub.latitude : null,
            longitude: linkedClub ? linkedClub.longitude : null,
            coverImage: initialCover,
            listedOnMap: true,
            sweatTags: preset?.sweatTags ?? [],
            paceOrLevel: linkedClub?.paceOrLevel || preset?.paceOrLevel || '',
            wetWeatherPlan: '',
            soloFriendly: linkedClub ? linkedClub.soloFriendly : true,
            capacity: preset?.capacity ?? '25',
            priceDollars: '0',
            waiverText: DEFAULT_WAIVER_TEXT,
          }}
        />
      </main>

      <SiteFooter />
    </div>
  )
}
