'use client'

import Link from 'next/link'
import { ArrowRight, ArrowUpRight, CreditCard, Link2, MapPin } from 'lucide-react'

interface HostStackSectionProps {
  totalEventsCount: number
  activeNearbyCount: number
  sampleHostedSlug: string | null
}

const PILLARS = [
  {
    num: '01',
    icon: Link2,
    title: 'One link',
    body: 'Pace groups, inline waivers, and instant QR passes. Zero app download.',
  },
  {
    num: '02',
    icon: CreditCard,
    title: 'Instant payouts',
    body: 'Host free or collect Card & PayNow straight to your bank.',
  },
  {
    num: '03',
    icon: MapPin,
    title: 'Built-in discovery',
    body: 'Every public session drops onto the live map automatically.',
  },
] as const

export function HostStackSection({
  totalEventsCount,
  activeNearbyCount,
  sampleHostedSlug,
}: HostStackSectionProps) {
  return (
    <section className="border-b border-[#0A0A0A]/10 bg-[#FAF9F5] py-12 text-[#0A0A0A] sm:py-16">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        {/* 3 Airy One-Line Editorial Pillars */}
        <div className="grid gap-3.5 md:grid-cols-3 md:gap-4">
          {PILLARS.map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.num}
                className="rounded-2xl border border-[#0A0A0A]/10 bg-white p-5 sm:p-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-medium text-[#737373]">
                    {item.num}
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0A0A0A] text-[#F4EB7A]">
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <h2 className="mt-4 text-base font-semibold tracking-[-0.02em] text-[#0A0A0A]">
                  {item.title}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[#525252]">{item.body}</p>
              </div>
            )
          })}
        </div>

        {/* Quiet Sample Link */}
        {sampleHostedSlug && (
          <div className="mt-6 flex justify-center">
            <Link
              href={`/e/${sampleHostedSlug}`}
              className="inline-flex items-center gap-1 text-xs font-medium lowercase text-[#525252] underline underline-offset-4 transition-colors hover:text-[#0A0A0A]"
            >
              <span>see a live event page</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {/* Mobile Live Map Bridge Card */}
        <div className="mt-8 overflow-hidden rounded-3xl bg-[#000000] p-6 text-white md:hidden">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F4EB7A]">
              {totalEventsCount} sessions · {activeNearbyCount > 0 ? `${activeNearbyCount} nearby` : 'live now'}
            </p>
          </div>
          <h3 className="mt-2.5 text-lg font-semibold tracking-[-0.02em] text-white">
            Joining a session instead?
          </h3>
          <Link
            href="/map"
            className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#F4EB7A] px-5 text-xs font-semibold lowercase text-[#000000] transition-colors hover:bg-[#EBE063]"
          >
            <span>open live map</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </section>
  )
}
