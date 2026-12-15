import { ArrowUpRight, QrCode } from 'lucide-react'

/** Marks a session that books on SweatBuddies: 1-tap RSVP, instant QR pass, waiver signed inline. */
export function NativePassBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F4EB7A] px-2 py-0.5 align-middle text-[10px] font-semibold text-[#0A0A0A]">
      <QrCode className="h-3 w-3" />
      {compact ? 'SweatBuddies pass' : '1-tap RSVP · instant QR pass'}
    </span>
  )
}

/** Marks a session whose booking happens on another platform. */
export function ExternalTag({ platform }: { platform?: string | null }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-black/15 px-2 py-0.5 align-middle text-[10px] font-medium text-[#737373]">
      {platform ? `Books on ${platform}` : 'External listing'}
      <ArrowUpRight className="h-2.5 w-2.5" />
    </span>
  )
}

/** One-line key explaining the two kinds of session. */
export function BookingLegend({ nativeCount, className = '' }: { nativeCount: number; className?: string }) {
  return (
    <div className={`flex flex-col gap-2 text-xs text-[#525252] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5 ${className}`}>
      <span className="inline-flex items-center gap-2">
        <NativePassBadge compact />
        <span>
          Book here in one tap: waiver signed inline, QR pass on your phone.
          {nativeCount === 0 ? ' None this week yet.' : ''}
        </span>
      </span>
      <span className="inline-flex items-center gap-2">
        <ExternalTag />
        <span>Opens the club&rsquo;s own Meetup, Reclub, Telegram or website.</span>
      </span>
    </div>
  )
}
