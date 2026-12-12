import { Activity, AtSign, BadgeCheck, ThumbsUp } from 'lucide-react'
import {
  formatStravaShortLabel,
  type HostTrustSummary,
} from '@/lib/host-trust-shared'

interface VerifiedHostBadgeProps {
  trust: HostTrustSummary | null | undefined
  size?: 'sm' | 'md'
}

export function VerifiedHostBadge({ trust, size = 'sm' }: VerifiedHostBadgeProps) {
  if (!trust) return null

  if (trust.isVerified) {
    return (
      <span
        title={trust.verificationLabel || 'Verified host'}
        className={`inline-flex items-center gap-1 rounded-full bg-[#0A0A0A] font-semibold text-[#F4EB7A] ${
          size === 'md' ? 'px-3 py-1 text-xs' : 'px-2 py-0.5 text-[10px]'
        }`}
      >
        <BadgeCheck className={size === 'md' ? 'h-3.5 w-3.5' : 'h-3 w-3'} />
        Verified host
      </span>
    )
  }

  return (
    <span
      title="New host building their checked-in session track record"
      className={`inline-flex items-center gap-1 rounded-full border border-black/10 bg-[#F6F6F5] font-medium text-[#525252] ${
        size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[10px]'
      }`}
    >
      New host
    </span>
  )
}

interface HostSocialLinksProps {
  instagram: string | null | undefined
  stravaUrl: string | null | undefined
  compact?: boolean
}

export function HostSocialLinks({ instagram, stravaUrl, compact = false }: HostSocialLinksProps) {
  if (!instagram && !stravaUrl) return null

  const pillClass = compact
    ? 'inline-flex items-center gap-1 rounded-full border border-black/12 bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-medium text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]'
    : 'inline-flex items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]'

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {instagram && (
        <a
          href={`https://instagram.com/${encodeURIComponent(instagram)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={pillClass}
        >
          <AtSign className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
          {instagram}
        </a>
      )}
      {stravaUrl && (
        <a
          href={stravaUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={pillClass}
        >
          <Activity className={compact ? 'h-3 w-3 text-[#FC4C02]' : 'h-3.5 w-3.5 text-[#FC4C02]'} />
          {formatStravaShortLabel(stravaUrl)}
        </a>
      )}
    </div>
  )
}

interface HostTrustMetricsBarProps {
  trust: HostTrustSummary | null | undefined
}

export function HostTrustMetricsBar({ trust }: HostTrustMetricsBarProps) {
  if (!trust) return null

  const hasScore = trust.wouldJoinAgainPct !== null && trust.feedbackCount > 0
  const hasStats = hasScore || trust.totalCheckedIn > 0 || trust.sessionsHosted > 0

  if (!hasStats && trust.topVibeTags.length === 0) return null

  return (
    <div className="mt-3 space-y-2 border-t border-black/10 pt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#525252]">
        {hasScore && (
          <span className="inline-flex items-center gap-1 font-semibold text-[#0A0A0A]">
            <ThumbsUp className="h-3.5 w-3.5 text-emerald-600" />
            {trust.wouldJoinAgainPct}% would join again
            <span className="font-normal text-[#737373]">({trust.feedbackCount})</span>
          </span>
        )}
        {trust.sessionsHosted > 0 && (
          <span>
            <strong className="font-semibold text-[#0A0A0A]">{trust.sessionsHosted}</strong>{' '}
            {trust.sessionsHosted === 1 ? 'session' : 'sessions'} hosted
          </span>
        )}
        {trust.totalCheckedIn > 0 && (
          <span>
            <strong className="font-semibold text-[#0A0A0A]">{trust.totalCheckedIn}</strong>{' '}
            checked in
          </span>
        )}
      </div>

      {trust.topVibeTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {trust.topVibeTags.map((tag) => (
            <span
              key={tag.slug}
              className="inline-flex items-center gap-1 rounded-full bg-[#F6F6F5] px-2.5 py-0.5 text-[11px] font-medium text-[#262626]"
            >
              {tag.label}
              <span className="font-mono text-[10px] text-[#737373]">{tag.count}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
