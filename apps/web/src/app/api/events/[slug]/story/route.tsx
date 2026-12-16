import { ImageResponse } from 'next/og'
import QRCode from 'qrcode'
import { getCategoryLabel } from '@/lib/directory-constants'
import {
  formatSgEventDateTime,
  formatSgd,
  getAppBaseUrl,
  getPublicHostedEventBySlug,
} from '@/lib/hosted-events'
import { getInviteCoverDataUrl } from '@/lib/invite-cover'
import { hasHostedEventEnded } from '@/lib/hosted-event-time'
import { parsePosterCover } from '@/lib/poster-studio'
import { invitationFromEvent } from '@/lib/session-invitation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const yellow = '#F4EB7A'
const black = '#11120F'
const white = '#FAF9F6'

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params
  const event = await getPublicHostedEventBySlug(slug)
  if (!event || event.status !== 'PUBLISHED' || hasHostedEventEnded(event))
    return new Response('Session unavailable', { status: 404 })
  const invitation = invitationFromEvent(event)
  const query = new URL(request.url).searchParams
  const flyer = query.get('style') === 'flyer'
  const poster = parsePosterCover(invitation.coverImage)
  const url = getAppBaseUrl(request.url) + '/e/' + encodeURIComponent(event.slug)
  const [photo, qr] = await Promise.all([
    getInviteCoverDataUrl(invitation.coverImage),
    QRCode.toDataURL(url, {
      margin: 4,
      width: 252,
      errorCorrectionLevel: 'M',
      color: { dark: '#10110F', light: '#FFFFFF' },
    }),
  ])
  const { dateLabel, timeLabel } = formatSgEventDateTime(invitation.startsAt, invitation.endsAt)
  const title = invitation.title
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/([+&]) /g, '$1\u00a0')
  const size = title.length > 70 ? 84 : title.length > 42 ? 102 : title.length > 26 ? 118 : 132
  const light = flyer || poster?.theme.ink === 'dark'
  const ink = light ? black : white
  const accent = light ? black : yellow
  const bg = flyer
    ? yellow
    : poster?.theme.ogBackground || 'linear-gradient(160deg,#3B5140 0%,#0F1914 70%,#0A100C 100%)'
  const alt = invitation.isFull ? 'Join waitlist' : 'Scan to join'
  const meta = getCategoryLabel(invitation.category) + '  ·  ' + formatSgd(invitation.priceCents)
  return new ImageResponse(
    <div
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        width: 1080,
        height: 1920,
        background: bg,
        color: ink,
        overflow: 'hidden',
        fontFamily: 'sans-serif',
        letterSpacing: '-0.025em',
      }}
    >
      {photo && (
        <div
          style={{
            display: 'flex',
            position: 'absolute',
            inset: 0,
            top: flyer ? 296 : 0,
            left: 0,
            width: 1080,
            height: flyer ? 580 : 1920,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt=""
            src={photo}
            width={1080}
            height={flyer ? 580 : 1920}
            style={{ objectFit: 'cover' }}
          />
          {!flyer && (
            <div
              style={{
                position: 'absolute',
                display: 'flex',
                left: 0,
                top: 0,
                width: 1080,
                height: 1920,
                background:
                  'linear-gradient(180deg,rgba(7,11,8,0.72) 0%,rgba(7,11,8,0.08) 24%,rgba(7,11,8,0.10) 35%,rgba(7,11,8,0.84) 63%,#090D0A 94%)',
              }}
            />
          )}
        </div>
      )}
      {!photo && (
        <div
          style={{
            display: 'flex',
            position: 'absolute',
            top: 310,
            left: 0,
            width: 1080,
            height: 570,
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
            background: flyer ? black : 'transparent',
          }}
        >
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                display: 'flex',
                width: 810 - i * 68,
                height: 360 - i * 42,
                border: '9px solid ' + (flyer ? yellow : accent),
                borderRadius: 600,
                transform: 'rotate(-24deg)',
                opacity: 0.84 - i * 0.09,
              }}
            />
          ))}
        </div>
      )}
      <div
        style={{
          display: 'flex',
          position: 'absolute',
          top: 185,
          left: 68,
          width: 944,
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', fontSize: 54, letterSpacing: '-0.062em', lineHeight: 1 }}>
          <span style={{ WebkitTextStroke: '1.5px ' + ink }}>sweat</span>
          <span style={{ color: accent, marginLeft: -1, transform: 'skewX(-12deg)' }}>buddies</span>
        </div>
        <div
          style={{
            display: 'flex',
            fontSize: 32,
            padding: '14px 26px',
            lineHeight: 1,
            borderRadius: 60,
            background: light ? black : yellow,
            color: light ? white : black,
            letterSpacing: '-0.02em',
            WebkitTextStroke: '0.5px ' + (light ? white : black),
          }}
        >
          {meta}
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          position: 'absolute',
          bottom: 310,
          left: 0,
          width: 1080,
          padding: flyer ? '46px 68px 0' : '0 68px',
          background: flyer ? yellow : 'transparent',
        }}
      >
        <div
          style={{
            display: 'block',
            fontSize: 43,
            letterSpacing: '-0.018em',
            WebkitTextStroke: '0.8px ' + accent,
            color: accent,
            marginBottom: 24,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {invitation.hostName}
        </div>
        <div
          style={{
            display: 'block',
            fontSize: size,
            lineHeight: 1.005,
            letterSpacing: '-0.043em',
            wordBreak: 'break-word',
            overflow: 'hidden',
            lineClamp: flyer ? 3 : 4,
            WebkitTextStroke: (size < 100 ? '2px ' : '3px ') + ink,
            ...(poster?.fontStyle === 'editorial' && !flyer ? { transform: 'skewX(-7deg)' } : {}),
          }}
        >
          {title}
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 46,
            paddingTop: 36,
            borderTop: '2px solid ' + (light ? 'rgba(17,18,15,0.48)' : 'rgba(255,255,255,0.52)'),
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', width: 660 }}>
            <div
              style={{
                display: 'flex',
                fontSize: 56,
                lineHeight: 1.1,
                letterSpacing: '-0.043em',
                WebkitTextStroke: '1.4px ' + ink,
              }}
            >
              {dateLabel}
            </div>
            <div
              style={{
                display: 'flex',
                fontSize: 44,
                lineHeight: 1.15,
                marginTop: 7,
                letterSpacing: '-0.027em',
              }}
            >
              {timeLabel}
            </div>
            <div
              style={{
                display: 'block',
                marginTop: 28,
                fontSize: 40,
                lineHeight: 1.18,
                letterSpacing: '-0.023em',
                wordBreak: 'break-word',
                overflow: 'hidden',
                lineClamp: 3,
                color: accent,
              }}
            >
              {invitation.locationName}
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                display: 'flex',
                background: '#FFFFFF',
                borderRadius: 22,
                overflow: 'hidden',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="" width={224} height={224} />
            </div>
            <span
              style={{
                display: 'flex',
                fontSize: 30,
                letterSpacing: '-0.015em',
                WebkitTextStroke: '0.55px ' + ink,
              }}
            >
              {alt}
            </span>
          </div>
        </div>
      </div>
    </div>,
    {
      width: 1080,
      height: 1920,
      headers: {
        'Cache-Control': 'private, no-store',
        'X-Invite-Cover': photo ? 'photo' : poster ? 'poster' : 'fallback',
        ...(query.get('download') === '1'
          ? {
              'Content-Disposition':
                'attachment; filename="' + slug.replace(/[^a-z0-9-]/gi, '') + '-story.png"',
            }
          : {}),
      },
    },
  )
}
