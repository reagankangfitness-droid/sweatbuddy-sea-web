import { ImageResponse } from 'next/og'
import { getCategoryLabel } from '@/lib/directory-constants'
import {
  formatSgEventDateTime,
  formatSgd,
  getPublicHostedEventBySlug,
} from '@/lib/hosted-events'
import { parsePosterCover } from '@/lib/poster-studio'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function truncate(text: string, maxLen: number): string {
  const clean = text.trim()
  if (clean.length <= maxLen) return clean
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params
  const event = await getPublicHostedEventBySlug(slug)

  if (!event) {
    return new Response('Event not found', { status: 404 })
  }

  const url = new URL(request.url)
  const isDownload = url.searchParams.get('download') === '1'

  const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
  const poster = parsePosterCover(event.coverImage)

  const isLightInk = poster ? poster.theme.ink === 'light' : true
  const isSwiss = poster?.theme.mode === 'swiss'
  const background = poster
    ? poster.theme.ogBackground
    : 'linear-gradient(160deg, #1C1917 0%, #111113 55%, #09090B 100%)'

  const inkColor = isLightInk ? '#FFFFFF' : '#0A0A0A'
  const mutedInk = isLightInk ? 'rgba(255, 255, 255, 0.72)' : 'rgba(10, 10, 10, 0.68)'
  const dividerColor = isLightInk ? 'rgba(255, 255, 255, 0.2)' : 'rgba(10, 10, 10, 0.14)'
  const cardBg = isLightInk ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.65)'
  const badgeBg = poster ? poster.theme.accentBadgeBg : 'rgba(255, 255, 255, 0.14)'
  const badgeText = poster ? poster.theme.accentBadgeText : '#FFFFFF'

  const fontFamily =
    poster?.fontStyle === 'editorial'
      ? 'serif'
      : poster?.fontStyle === 'mono'
        ? 'monospace'
        : 'sans-serif'

  const spotsBadge =
    event.capacity === null
      ? `${event.confirmedCount > 0 ? `${event.confirmedCount} going` : 'Open spots'}`
      : event.isFull
        ? 'Waitlist open'
        : `${event.spotsLeft} spot${event.spotsLeft === 1 ? '' : 's'} left`

  const priceBadge = formatSgd(event.priceCents)

  return new ImageResponse(
    (
      <div
        style={{
          width: '1080px',
          height: '1920px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '130px 84px 120px 84px',
          background,
          color: inkColor,
          fontFamily: 'sans-serif',
          position: 'relative',
        }}
      >
        {isSwiss && (
          <div
            style={{
              position: 'absolute',
              top: '56px',
              left: '44px',
              right: '44px',
              bottom: '56px',
              border: `2px solid ${dividerColor}`,
              borderRadius: '36px',
              display: 'flex',
            }}
          />
        )}

        {/* Top Row: Category + Price + Live Spots */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '24px',
            width: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div
                style={{
                  display: 'flex',
                  padding: '14px 28px',
                  borderRadius: '999px',
                  backgroundColor: badgeBg,
                  color: badgeText,
                  fontSize: '26px',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                }}
              >
                {getCategoryLabel(event.category)}
              </div>
              <div
                style={{
                  display: 'flex',
                  padding: '14px 28px',
                  borderRadius: '999px',
                  border: `2px solid ${dividerColor}`,
                  fontSize: '26px',
                  fontWeight: 600,
                }}
              >
                {priceBadge}
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              alignSelf: 'flex-start',
              padding: '14px 26px',
              borderRadius: '999px',
              backgroundColor: isLightInk
                ? 'rgba(16, 185, 129, 0.22)'
                : 'rgba(10, 10, 10, 0.08)',
              fontSize: '26px',
              fontWeight: 600,
            }}
          >
            <div
              style={{
                width: '14px',
                height: '14px',
                borderRadius: '999px',
                backgroundColor: event.isFull ? '#F59E0B' : '#10B981',
                display: 'flex',
              }}
            />
            <span>{spotsBadge}</span>
          </div>
        </div>

        {/* Center Hero Title & Groups */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '36px',
            width: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: event.title.length > 36 ? '88px' : '104px',
              fontWeight: 700,
              lineHeight: 1.04,
              letterSpacing: poster?.fontStyle === 'mono' ? '0.01em' : '-0.035em',
              fontFamily,
              fontStyle: poster?.fontStyle === 'editorial' ? 'italic' : 'normal',
              textTransform: poster?.fontStyle === 'mono' ? 'uppercase' : 'none',
            }}
          >
            {truncate(event.title, 76)}
          </div>

          {event.groupBuckets.length > 0 && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '14px',
              }}
            >
              {event.groupBuckets.slice(0, 4).map((bucket) => (
                <div
                  key={bucket.label}
                  style={{
                    display: 'flex',
                    padding: '12px 24px',
                    borderRadius: '18px',
                    border: `1.5px solid ${dividerColor}`,
                    backgroundColor: cardBg,
                    fontSize: '26px',
                    fontWeight: 600,
                  }}
                >
                  {truncate(bucket.label, 28)}
                </div>
              ))}
            </div>
          )}

          {/* Details Card */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '20px',
              padding: '38px 40px',
              borderRadius: '30px',
              border: `2px solid ${dividerColor}`,
              backgroundColor: cardBg,
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div
                style={{
                  display: 'flex',
                  fontSize: '20px',
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: mutedInk,
                }}
              >
                WHEN
              </div>
              <div style={{ display: 'flex', fontSize: '36px', fontWeight: 700 }}>
                {`${dateLabel} · ${timeLabel}`}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                height: '1.5px',
                backgroundColor: dividerColor,
                width: '100%',
              }}
            />

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div
                style={{
                  display: 'flex',
                  fontSize: '20px',
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: mutedInk,
                }}
              >
                MEETING SPOT
              </div>
              <div style={{ display: 'flex', fontSize: '34px', fontWeight: 600 }}>
                {truncate(event.locationName, 54)}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                height: '1.5px',
                backgroundColor: dividerColor,
                width: '100%',
              }}
            />

            <div style={{ display: 'flex', fontSize: '26px', color: mutedInk }}>
              {`Hosted by ${truncate(event.hostName, 36)}`}
            </div>
          </div>
        </div>

        {/* Bottom Brand CTA Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: `2px solid ${dividerColor}`,
            paddingTop: '32px',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '54px',
                height: '54px',
                borderRadius: '16px',
                backgroundColor: isLightInk ? '#FFFFFF' : '#0A0A0A',
                color: isLightInk ? '#0A0A0A' : '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '26px',
                fontWeight: 800,
              }}
            >
              S.
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', fontSize: '30px', fontWeight: 700 }}>
                sweatbuddies
              </div>
              <div style={{ display: 'flex', fontSize: '20px', color: mutedInk }}>
                1-tap RSVP · Instant QR pass
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              padding: '16px 28px',
              borderRadius: '999px',
              backgroundColor: isLightInk ? '#FFFFFF' : '#0A0A0A',
              color: isLightInk ? '#0A0A0A' : '#FFFFFF',
              fontSize: '24px',
              fontWeight: 700,
            }}
          >
            Tap link to join
          </div>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1920,
      headers: {
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
        ...(isDownload
          ? { 'Content-Disposition': `attachment; filename="${event.slug}-story.png"` }
          : {}),
      },
    },
  )
}
