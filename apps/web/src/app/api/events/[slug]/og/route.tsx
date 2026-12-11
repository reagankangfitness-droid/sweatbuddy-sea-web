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
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params
  const event = await getPublicHostedEventBySlug(slug)

  if (!event) {
    return new Response('Event not found', { status: 404 })
  }

  const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
  const poster = parsePosterCover(event.coverImage)

  const isLightInk = poster ? poster.theme.ink === 'light' : true
  const isSwiss = poster?.theme.mode === 'swiss'
  const background = poster
    ? poster.theme.ogBackground
    : 'linear-gradient(135deg, #1C1917 0%, #111113 52%, #09090B 100%)'

  const inkColor = isLightInk ? '#FFFFFF' : '#0A0A0A'
  const mutedInk = isLightInk ? 'rgba(255, 255, 255, 0.72)' : 'rgba(10, 10, 10, 0.68)'
  const dividerColor = isLightInk ? 'rgba(255, 255, 255, 0.18)' : 'rgba(10, 10, 10, 0.14)'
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
  const groupsSummary =
    event.groupBuckets.length > 0
      ? truncate(
          event.groupBuckets.map((g) => g.label).join(' · '),
          64,
        )
      : null

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 64px',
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
              top: '24px',
              left: '24px',
              right: '24px',
              bottom: '24px',
              border: `2px solid ${dividerColor}`,
              borderRadius: '20px',
              display: 'flex',
            }}
          />
        )}

        {/* Top badges */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '10px 20px',
                borderRadius: '999px',
                backgroundColor: badgeBg,
                color: badgeText,
                fontSize: '20px',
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
                alignItems: 'center',
                padding: '10px 20px',
                borderRadius: '999px',
                border: `1.5px solid ${dividerColor}`,
                color: inkColor,
                fontSize: '20px',
                fontWeight: 600,
              }}
            >
              {priceBadge}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 20px',
              borderRadius: '999px',
              backgroundColor: isLightInk ? 'rgba(16, 185, 129, 0.2)' : 'rgba(10, 10, 10, 0.08)',
              color: inkColor,
              fontSize: '20px',
              fontWeight: 600,
            }}
          >
            <div
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '999px',
                backgroundColor: event.isFull ? '#F59E0B' : '#10B981',
                display: 'flex',
              }}
            />
            <span>{spotsBadge}</span>
          </div>
        </div>

        {/* Main display title */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
            marginTop: '12px',
            marginBottom: '12px',
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: event.title.length > 42 ? '58px' : '70px',
              fontWeight: 700,
              lineHeight: 1.06,
              letterSpacing: poster?.fontStyle === 'mono' ? '0.01em' : '-0.03em',
              fontFamily,
              fontStyle: poster?.fontStyle === 'editorial' ? 'italic' : 'normal',
              textTransform: poster?.fontStyle === 'mono' ? 'uppercase' : 'none',
            }}
          >
            {truncate(event.title, 74)}
          </div>

          {groupsSummary && (
            <div
              style={{
                display: 'flex',
                fontSize: '24px',
                color: mutedInk,
                fontWeight: 500,
              }}
            >
              {groupsSummary}
            </div>
          )}
        </div>

        {/* Footer metadata */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            borderTop: `1.5px solid ${dividerColor}`,
            paddingTop: '24px',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', fontSize: '26px', fontWeight: 700 }}>
              {`${dateLabel} · ${timeLabel}`}
            </div>
            <div style={{ display: 'flex', fontSize: '22px', color: mutedInk }}>
              {truncate(`${event.locationName} · Hosted by ${event.hostName}`, 62)}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '999px',
                backgroundColor: isLightInk ? '#FFFFFF' : '#0A0A0A',
                color: isLightInk ? '#0A0A0A' : '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                fontWeight: 800,
              }}
            >
              S.
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <div style={{ display: 'flex', fontSize: '22px', fontWeight: 700 }}>
                sweatbuddies
              </div>
              <div
                style={{
                  display: 'flex',
                  fontSize: '13px',
                  letterSpacing: '0.14em',
                  color: mutedInk,
                  textTransform: 'uppercase',
                }}
              >
                LIVE SESSIONS
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
      },
    },
  )
}
