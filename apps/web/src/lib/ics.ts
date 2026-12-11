function formatIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

export interface IcsEventInput {
  uid: string
  title: string
  description?: string | null
  location: string
  locationUrl?: string | null
  routeUrl?: string | null
  latitude?: number | null
  longitude?: number | null
  startsAt: Date
  endsAt?: Date | null
  eventUrl: string
}

export function buildEventIcs(input: IcsEventInput): string {
  const start = new Date(input.startsAt)
  const end = input.endsAt
    ? new Date(input.endsAt)
    : new Date(start.getTime() + 60 * 60 * 1000)

  const hasValidGeo =
    typeof input.latitude === 'number' &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.latitude) &&
    Number.isFinite(input.longitude) &&
    Math.abs(input.latitude) <= 90 &&
    Math.abs(input.longitude) <= 180

  const pinUrl =
    input.locationUrl ||
    (hasValidGeo ? `https://maps.google.com/?q=${input.latitude},${input.longitude}` : null)

  const descriptionParts = [
    input.description?.trim() || null,
    pinUrl ? `Map: ${pinUrl}` : null,
    input.routeUrl?.trim() ? `Route: ${input.routeUrl.trim()}` : null,
    `Event details: ${input.eventUrl}`,
  ].filter(Boolean)

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SweatBuddies//Singapore Fitness Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(input.uid)}@sweatbuddies.co`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(input.title)}`,
    `LOCATION:${escapeIcsText(input.location)}`,
    ...(hasValidGeo ? [`GEO:${input.latitude};${input.longitude}`] : []),
    `DESCRIPTION:${escapeIcsText(descriptionParts.join('\n\n'))}`,
    `URL:${input.eventUrl}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]

  return `${lines.join('\r\n')}\r\n`
}
