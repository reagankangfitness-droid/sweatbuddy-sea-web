import { getCategoryLabel } from '@/lib/directory-constants'
import { parsePosterCover, type PosterFontStyle } from '@/lib/poster-studio'
import { getDefaultCoverForCategory } from '@/lib/sg-spots'

interface EventCoverVisualProps {
  coverImage: string | null | undefined
  title: string
  category: string
  subtitle?: string | null
  dateLabel?: string | null
  badgeLabel?: string | null
  size?: 'poster' | 'card' | 'thumb'
  className?: string
}

function getTitleFontClasses(fontStyle: PosterFontStyle, size: 'poster' | 'card' | 'thumb'): string {
  const sizeClass =
    size === 'thumb'
      ? 'text-[11px] leading-tight line-clamp-2'
      : size === 'card'
        ? 'text-lg leading-snug line-clamp-2'
        : 'text-2xl sm:text-[28px] leading-[1.08] line-clamp-3'

  if (fontStyle === 'editorial') {
    return `${sizeClass} font-serif italic font-semibold tracking-[-0.02em]`
  }
  if (fontStyle === 'mono') {
    return `${sizeClass} font-mono font-bold uppercase tracking-[0.02em]`
  }
  return `${sizeClass} font-semibold tracking-[-0.035em]`
}

const GRAIN_SVG_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.18'/%3E%3C/svg%3E\")"

export function EventCoverVisual({
  coverImage,
  title,
  category,
  subtitle,
  dateLabel,
  badgeLabel,
  size = 'poster',
  className = '',
}: EventCoverVisualProps) {
  const poster = parsePosterCover(coverImage)

  if (!poster) {
    const src = coverImage || getDefaultCoverForCategory(category)
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={title || 'Event cover'}
        loading={size === 'poster' ? 'eager' : 'lazy'}
        className={`h-full w-full object-cover ${className}`}
      />
    )
  }

  const { theme, fontStyle } = poster
  const isLightInk = theme.ink === 'light'
  const isSwiss = theme.mode === 'swiss'
  const textColor = isLightInk ? 'text-white' : 'text-[#0A0A0A]'
  const mutedColor = isLightInk ? 'text-white/75' : 'text-[#0A0A0A]/65'
  const borderColor = isLightInk ? 'border-white/20' : 'border-[#0A0A0A]/15'

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between overflow-hidden select-none ${textColor} ${className}`}
      style={{ background: theme.cssBackground }}
    >
      {/* Subtle analog grain texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60 mix-blend-overlay"
        style={{ backgroundImage: GRAIN_SVG_DATA_URI }}
      />

      {/* Swiss editorial grid lines for the Swiss Flyer mode */}
      {isSwiss && size !== 'thumb' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(10,10,10,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(10,10,10,0.06) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />
      )}

      {/* Top metadata row */}
      <div
        className={`relative z-10 flex items-center justify-between gap-2 ${
          size === 'thumb' ? 'p-2' : size === 'card' ? 'p-3.5' : 'p-5'
        }`}
      >
        <span
          className={`inline-flex items-center rounded-full font-mono font-semibold uppercase tracking-wider ${
            size === 'thumb' ? 'px-1.5 py-0.5 text-[8px]' : 'px-2.5 py-1 text-[10px]'
          }`}
          style={{
            backgroundColor: theme.accentBadgeBg,
            color: theme.accentBadgeText,
          }}
        >
          {getCategoryLabel(category)}
        </span>

        {size !== 'thumb' && (badgeLabel || dateLabel) && (
          <span className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${mutedColor}`}>
            {badgeLabel || dateLabel}
          </span>
        )}
      </div>

      {/* Center / lower display typography */}
      <div
        className={`relative z-10 ${
          size === 'thumb' ? 'px-2 pb-2' : size === 'card' ? 'px-3.5 pb-3.5' : 'px-5 pb-5'
        }`}
      >
        {isSwiss && size === 'poster' && (
          <div className={`mb-3 border-t ${borderColor}`} />
        )}
        <p className={getTitleFontClasses(fontStyle, size)}>
          {title.trim() || 'Your session title'}
        </p>

        {size !== 'thumb' && (subtitle || dateLabel) && (
          <div
            className={`mt-2.5 flex items-center justify-between gap-2 border-t pt-2 font-mono text-[10px] ${borderColor} ${mutedColor}`}
          >
            <span className="truncate">{subtitle || 'Live session'}</span>
            {size === 'poster' && <span className="shrink-0">SWEATBUDDIES</span>}
          </div>
        )}
      </div>
    </div>
  )
}
