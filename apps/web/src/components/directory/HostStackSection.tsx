'use client'

import Link from 'next/link'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Layers,
  MapPin,
  QrCode,
  Radio,
  ShieldCheck,
} from 'lucide-react'

interface HostStackSectionProps {
  totalEventsCount: number
  activeNearbyCount: number
  sampleHostedSlug: string | null
}

const HOST_FEATURES = [
  {
    num: '[ 01 ]',
    icon: Layers,
    title: 'Pace, wave & court slots',
    body: 'Split 5K Chill / 10K Tempo, cold-plunge waves, or court levels — each with its own capacity cap and automatic FIFO waitlist.',
  },
  {
    num: '[ 02 ]',
    icon: ShieldCheck,
    title: 'Inline waivers & instant payouts',
    body: 'Collect mandatory digital signatures right inside RSVP and accept Card or PayNow settled directly to your bank via Stripe.',
  },
  {
    num: '[ 03 ]',
    icon: QrCode,
    title: '1-tap door check-in & co-host links',
    body: 'Tap names or scan QR passes at 6:30 AM, share a pacer door link, and see private attendee show-up reliability.',
  },
  {
    num: '[ 04 ]',
    icon: BadgeCheck,
    title: 'Verified Host badge & IG Story cards',
    body: 'Build real trust with check-in-gated vibe checks, social handle links, and auto-generated IG Story promo graphics.',
  },
  {
    num: '[ 05 ]',
    icon: Radio,
    title: '1-click attendee blasts & weather beacons',
    body: 'Email confirmed guests or post a live "Dry & On" / "Moved to shelter" beacon without managing a 200-person chat.',
  },
  {
    num: '[ 06 ]',
    icon: MapPin,
    title: 'Free discovery on the live map',
    body: 'Every public session automatically drops a live pin so solo movers nearby discover your crew without paid ads.',
  },
] as const

const REPLACED_TOOLS = [
  'Strava events',
  'WhatsApp polls',
  'Google Forms',
  'PayNow screenshots',
  'Paper waivers',
]

export function HostStackSection({
  totalEventsCount,
  activeNearbyCount,
  sampleHostedSlug,
}: HostStackSectionProps) {
  return (
    <section className="border-b border-[#0A0A0A]/10 bg-[#FAF9F5] py-14 text-[#0A0A0A] sm:py-20">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        {/* Top Editorial Intro + Stack Replacement Bar */}
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#525252]">
              [ Built for fitness &amp; wellness hosts ]
            </p>
            <h2 className="mt-2.5 max-w-2xl text-3xl font-semibold leading-[1.06] tracking-[-0.035em] text-[#0A0A0A] sm:text-4xl lg:text-[2.75rem]">
              Replace 5 messy tools with one link-in-bio page.
            </h2>
            <p className="mt-3.5 max-w-xl text-sm leading-relaxed text-[#525252] sm:text-base">
              Whether you lead a weekly run club, pop-up Pilates class, padel mixer, or cold-plunge
              session — spin up a branded event page in 60 seconds with zero app download for your
              guests.
            </p>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[#0A0A0A]/12 bg-white p-4 sm:p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#737373]">
                Ditch the duct-tape stack
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {REPLACED_TOOLS.map((tool) => (
                  <span
                    key={tool}
                    className="rounded-full border border-[#0A0A0A]/10 bg-[#F6F6F5] px-2.5 py-1 text-[11px] font-medium text-[#737373] line-through decoration-[#0A0A0A]/35"
                  >
                    {tool}
                  </span>
                ))}
              </div>
              <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[#0A0A0A]/10 pt-3">
                <span className="font-mono text-xs font-semibold text-[#0A0A0A]">
                  1 link: sweatbuddies.co/e/your-session
                </span>
                <span className="rounded-full bg-[#0A0A0A] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#F4EB7A]">
                  Free to start
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 6 Real Vertical Features Grid */}
        <div className="mt-10 grid gap-3.5 sm:mt-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
          {HOST_FEATURES.map((feat) => {
            const Icon = feat.icon
            return (
              <div
                key={feat.num}
                className="flex flex-col justify-between rounded-2xl border border-[#0A0A0A]/12 bg-white p-5 transition-colors hover:border-[#0A0A0A]/35 sm:p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-[#737373]">
                      {feat.num}
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0A0A0A] text-[#F4EB7A]">
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold tracking-[-0.02em] text-[#0A0A0A] sm:text-lg">
                    {feat.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#525252] sm:text-sm">
                    {feat.body}
                  </p>
                </div>
              </div>
            )
          })}
        </div>

        {/* Action Strip + Mobile Live Map Entry Card */}
        <div className="mt-8 flex flex-col gap-3 sm:mt-10 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <Link
              href="/host/new"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-6 text-sm font-semibold lowercase text-[#F4EB7A] shadow-md transition-colors hover:bg-[#262626]"
            >
              <span>build your first event in 60s</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            {sampleHostedSlug && (
              <Link
                href={`/e/${sampleHostedSlug}`}
                className="inline-flex h-12 items-center justify-center gap-1.5 rounded-full border border-[#0A0A0A]/15 bg-white px-5 text-sm font-medium lowercase text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
              >
                <span>see a live event page</span>
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            )}
          </div>
          <p className="text-center text-xs text-[#737373] sm:text-right">
            No login wall to design your page · Only sign in when you publish
          </p>
        </div>

        {/* Mobile-only Live Map Bridge Card (since full-bleed map lives on /map on mobile) */}
        <div className="mt-10 overflow-hidden rounded-3xl bg-[#000000] p-6 text-white md:hidden">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F4EB7A]">
              Live map · {totalEventsCount} sessions this week
            </p>
          </div>
          <h3 className="mt-2.5 text-xl font-semibold tracking-[-0.03em] text-white">
            Want to join a session instead?
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-white/70">
            Browse today&apos;s runs, padel mixers, and outdoor Pilates live on the map
            {activeNearbyCount > 0 ? ` with ${activeNearbyCount} sweatbuddies active nearby.` : '.'}
          </p>
          <Link
            href="/map"
            className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-5 text-xs font-semibold lowercase text-[#000000] transition-colors hover:bg-[#EBE063]"
          >
            <span>open full-screen live map</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </section>
  )
}
