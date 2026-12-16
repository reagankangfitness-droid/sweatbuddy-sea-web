import { ImageResponse } from 'next/og'
import { getCategoryLabel } from '@/lib/directory-constants'
import { formatSgEventDateTime, formatSgd, getPublicHostedEventBySlug } from '@/lib/hosted-events'
import { getInviteCoverDataUrl } from '@/lib/invite-cover'
import { parsePosterCover } from '@/lib/poster-studio'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function trimLabel(value: string, max: number) {
  const letters = Array.from(value.trim().replace(/\s+/g, ' '))
  return letters.length <= max
    ? letters.join('')
    : letters
        .slice(0, max - 1)
        .join('')
        .trimEnd() + '…'
}

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params
  const event = await getPublicHostedEventBySlug(slug)
  if (!event || (event.status !== 'PUBLISHED' && event.status !== 'CANCELLED')) {
    return new Response('Event not found', { status: 404 })
  }

  const { dateLabel, timeLabel } = formatSgEventDateTime(event.startsAt, event.endsAt)
  const poster = parsePosterCover(event.coverImage)
  const photo = await getInviteCoverDataUrl(event.coverImage)
  const light = poster?.theme.ink !== 'dark'
  const ink = light ? '#FAF9F6' : '#11120F'
  const accent = light ? '#F4EB7A' : '#303D2D'
  const background = poster?.theme.ogBackground || '#10110F'
  const title = trimLabel(event.title, 120).replace(/([+&]) /g, '$1\u00a0')
  const size = photo
    ? title.length > 36
      ? 54
      : title.length > 25
        ? 68
        : 78
    : title.length > 50
      ? 68
      : 88
  const category = event.status === 'CANCELLED' ? 'Cancelled' : getCategoryLabel(event.category)
  const labelWidth = photo ? 563 : 1080

  const cache = event.listedOnMap
    ? 'public, max-age=60, s-maxage=300, stale-while-revalidate=600'
    : 'private, no-store'
  const card = new ImageResponse(
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: 1200,
        height: 630,
        position: 'relative',
        background,
        color: ink,
        padding: '46px 55px 48px',
        fontFamily: 'sans-serif',
        justifyContent: 'space-between',
        overflow: 'hidden',
      }}
    >
      {photo && (
        <div
          style={{
            display: 'flex',
            position: 'absolute',
            right: 0,
            top: 0,
            width: 740,
            height: 630,
          }}
        >
          {/* next/og consumes the embedded image directly. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="" src={photo} width={740} height={630} style={{ objectFit: 'cover' }} />
          <div
            style={{
              display: 'flex',
              position: 'absolute',
              top: 0,
              left: 0,
              width: 740,
              height: 630,
              background:
                'linear-gradient(90deg, #10110F 0%, rgba(16,17,15,0.88) 10%, rgba(16,17,15,0) 47%)',
            }}
          />
        </div>
      )}
      {poster?.theme.mode === 'swiss' && (
        <div
          style={{
            display: 'flex',
            position: 'absolute',
            top: 20,
            left: 20,
            width: 1160,
            height: 590,
            border: '2px solid #11120F',
            borderRadius: 24,
          }}
        />
      )}

      <div style={{ display: 'flex', fontSize: 38, letterSpacing: '-0.055em', lineHeight: 1 }}>
        <span style={{ WebkitTextStroke: '1px ' + ink }}>sweat</span>
        <span style={{ color: accent, marginLeft: -2, transform: 'skewX(-12deg)' }}>buddies</span>
      </div>
      <div
        style={{
          display: 'flex',
          position: 'absolute',
          right: 55,
          ...(photo ? { bottom: 48 } : { top: 46 }),
          backgroundColor: poster?.theme.accentBadgeBg || '#F4EB7A',
          color: poster?.theme.accentBadgeText || '#11120F',
          fontSize: 24,
          letterSpacing: '-0.02em',
          padding: '10px 21px',
          borderRadius: 60,
          fontWeight: 700,
        }}
      >
        {event.status === 'CANCELLED' ? category : category + '  ·  ' + formatSgd(event.priceCents)}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', width: labelWidth, gap: 19 }}>
        <div style={{ display: 'flex', fontSize: 27, letterSpacing: '-0.025em', color: accent }}>
          {dateLabel + '  ·  ' + timeLabel}
        </div>
        <div
          style={{
            display: 'block',
            overflow: 'hidden',
            lineClamp: 3,
            fontSize: size,
            lineHeight: 1.025,
            letterSpacing: '-0.038em',
            fontWeight: 700,
            WebkitTextStroke: '2px ' + ink,
            wordBreak: 'break-word',
            ...(poster?.fontStyle === 'editorial' ? { transform: 'skewX(-8deg)' } : {}),
            textTransform: poster?.fontStyle === 'mono' ? 'uppercase' : 'none',
          }}
        >
          {title}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: labelWidth }}>
        <div
          style={{
            display: 'flex',
            fontSize: 30,
            letterSpacing: '-0.032em',
            WebkitTextStroke: '0.45px ' + ink,
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
          }}
        >
          {'Hosted by ' + trimLabel(event.hostName, 40)}
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            fontSize: 25,
            letterSpacing: '-0.02em',
            opacity: 0.88,
          }}
        >
          <svg
            width="25"
            height="25"
            viewBox="0 0 24 24"
            fill="none"
            stroke={ink}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
          <span
            style={{
              maxWidth: labelWidth - 38,
              overflow: 'hidden',
              whiteSpace: 'nowrap',
              textOverflow: 'ellipsis',
            }}
          >
            {trimLabel(event.locationName, 64)}
          </span>
        </div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: {
        'Cache-Control': cache,
      },
    },
  )

  if (!photo) return card
  // Compress the large, photographic PNG for mobile chat previews.
  const { default: sharp } = await import('sharp')
  const jpeg = await sharp(await card.arrayBuffer())
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer()
  return new Response(new Uint8Array(jpeg), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': cache },
  })
}
