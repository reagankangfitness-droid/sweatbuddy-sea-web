import { getTelegramShareUrl, getWhatsAppShareUrl } from '@/lib/community'
import { formatSgEventDateTime, formatSgd, type PublicHostedEventView } from '@/lib/hosted-events'

/** Only guest-facing fields belong in share text or artwork. */
export interface SessionInvitation {
  slug: string
  title: string
  startsAt: string
  endsAt: string | null
  locationName: string
  priceCents: number
  hostName: string
  coverImage: string | null
  category: string
  paceOrLevel: string | null
  listedOnMap: boolean
  isFull: boolean
}

// Select each field explicitly. The source also contains guest names and internal IDs.
export function invitationFromEvent(event: PublicHostedEventView): SessionInvitation {
  return {
    slug: event.slug,
    title: event.title,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    locationName: event.locationName,
    priceCents: event.priceCents,
    hostName: event.hostName,
    coverImage: event.coverImage,
    category: event.category,
    paceOrLevel: event.paceOrLevel,
    listedOnMap: event.listedOnMap,
    isFull:
      event.isFull ||
      (event.groupBuckets.length > 0 && event.groupBuckets.every((group) => group.isFull)),
  }
}

// Keep the first draft free of secondary links and account email addresses.
function publicLine(value: string | null) {
  return (value ?? '')
    .replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function buildInviteText(session: SessionInvitation): string {
  const { dateLabel, timeLabel } = formatSgEventDateTime(session.startsAt, session.endsAt)
  const title = publicLine(session.title) || 'Join us for a workout'
  const host = publicLine(session.hostName)
  const details = [
    `${dateLabel} · ${timeLabel}`,
    publicLine(session.locationName),
    [formatSgd(session.priceCents), publicLine(session.paceOrLevel)].filter(Boolean).join(' · '),
  ]
  return [
    host ? `${title} with ${host}` : title,
    details.filter(Boolean).join('\n'),
    session.isFull ? 'We’re full, but you can join the waitlist.' : 'Coming along? Save your spot.',
  ].join('\n\n')
}

export function inviteLinks(message: string, url: string) {
  // Telegram carries the link separately. Remove pasted copies of this exact
  // link from the message without changing longer URLs or other session links.
  const body = message
    .replace(/https?:\/\/[^\s<>"']+/gi, (part) => {
      if (!part.startsWith(url)) return part
      const tail = part.slice(url.length)
      return /^[.,!?;:)]*$/.test(tail) ? tail : part
    })
    .replace(/[\uD800-\uDFFF]/gu, '\uFFFD')
    .trim()
  const text = [body, url].filter(Boolean).join('\n')
  return {
    text,
    whatsapp: getWhatsAppShareUrl(text),
    telegram: getTelegramShareUrl(body, url),
  }
}
