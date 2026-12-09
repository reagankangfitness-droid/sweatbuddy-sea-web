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
  startsAt: Date
  endsAt?: Date | null
  eventUrl: string
}

export function buildEventIcs(input: IcsEventInput): string {
  const start = new Date(input.startsAt)
  const end = input.endsAt
    ? new Date(input.endsAt)
    : new Date(start.getTime() + 60 * 60 * 1000)

  const descriptionParts = [
    input.description?.trim() || null,
    input.locationUrl ? `Map: ${input.locationUrl}` : null,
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
    `DESCRIPTION:${escapeIcsText(descriptionParts.join('\n\n'))}`,
    `URL:${input.eventUrl}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]

  return `${lines.join('\r\n')}\r\n`
}
