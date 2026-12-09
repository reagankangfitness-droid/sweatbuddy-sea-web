import { sendEmail } from '@/lib/email'
import { formatSgEventDateTime, formatSgd } from '@/lib/hosted-events'

interface TicketEmailInput {
  to: string
  attendeeName: string
  eventTitle: string
  hostName: string
  startsAt: Date
  endsAt?: Date | null
  locationName: string
  locationUrl?: string | null
  ticketCode: string
  amountCents: number
  ticketUrl: string
  icsUrl: string
  promotedFromWaitlist?: boolean
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export async function sendHostedEventTicketEmail(input: TicketEmailInput): Promise<void> {
  if (!process.env.RESEND_API_KEY) return

  const { dateLabel, timeLabel } = formatSgEventDateTime(input.startsAt, input.endsAt)
  const priceLabel = formatSgd(input.amountCents)
  const mapsUrl =
    input.locationUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${input.locationName} Singapore`)}`

  const headingBadge = input.promotedFromWaitlist
    ? 'Spot Opened · Waitlist Confirmed'
    : 'SweatBuddies Ticket Confirmed'

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0A0A0A;background:#FFFFFF;">
      <p style="font-size:11px;font-family:monospace;letter-spacing:0.12em;text-transform:uppercase;color:#737373;margin:0 0 8px;">${headingBadge}</p>
      <h1 style="font-size:24px;font-weight:600;letter-spacing:-0.02em;margin:0 0 6px;">${escapeHtml(input.eventTitle)}</h1>
      <p style="font-size:14px;color:#525252;margin:0 0 20px;">Hosted by ${escapeHtml(input.hostName)}</p>

      <div style="border:1px solid #E5E5E5;border-radius:16px;padding:18px;background:#F6F6F5;margin-bottom:20px;">
        <p style="margin:0 0 6px;font-size:12px;color:#737373;">Ticket code</p>
        <p style="margin:0 0 14px;font-size:20px;font-family:monospace;font-weight:700;letter-spacing:0.08em;">${escapeHtml(input.ticketCode)}</p>
        <p style="margin:0 0 4px;font-size:14px;font-weight:600;">${escapeHtml(dateLabel)} · ${escapeHtml(timeLabel)}</p>
        <p style="margin:0 0 8px;font-size:14px;color:#404040;">${escapeHtml(input.locationName)}</p>
        <p style="margin:0;font-size:12px;color:#525252;">Attendee: ${escapeHtml(input.attendeeName)} · ${escapeHtml(priceLabel)}</p>
      </div>

      <p style="margin:0 0 12px;">
        <a href="${escapeHtml(input.ticketUrl)}" style="display:inline-block;background:#0A0A0A;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:9999px;">
          Open QR ticket
        </a>
      </p>
      <p style="margin:0;font-size:13px;color:#525252;">
        <a href="${escapeHtml(input.icsUrl)}" style="color:#0A0A0A;">Download calendar (.ics)</a>
        &nbsp;·&nbsp;
        <a href="${escapeHtml(mapsUrl)}" style="color:#0A0A0A;">Open Google Maps</a>
      </p>
    </div>
  `

  const subject = input.promotedFromWaitlist
    ? `Spot opened — you're in: ${input.eventTitle} (${input.ticketCode})`
    : `You're in: ${input.eventTitle} (${input.ticketCode})`

  const result = await sendEmail({
    to: input.to,
    subject,
    html,
    text: `${input.promotedFromWaitlist ? 'A spot opened up from the waitlist! ' : ''}You're confirmed for ${input.eventTitle} (${dateLabel}, ${timeLabel}) at ${input.locationName}. Ticket code: ${input.ticketCode}. View QR ticket: ${input.ticketUrl}`,
  })

  if (!result.success) {
    console.warn('[ticket-email] failed to send:', result.error)
  }
}

export async function sendWaitlistJoinedEmail(input: {
  to: string
  attendeeName: string
  eventTitle: string
  hostName: string
  startsAt: Date
  endsAt?: Date | null
  locationName: string
  position: number
  statusUrl: string
}): Promise<void> {
  if (!process.env.RESEND_API_KEY) return

  const { dateLabel, timeLabel } = formatSgEventDateTime(input.startsAt, input.endsAt)
  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0A0A0A;background:#FFFFFF;">
      <p style="font-size:11px;font-family:monospace;letter-spacing:0.12em;text-transform:uppercase;color:#737373;margin:0 0 8px;">SweatBuddies Waitlist</p>
      <h1 style="font-size:22px;font-weight:600;letter-spacing:-0.02em;margin:0 0 6px;">You're #${input.position} on the waitlist</h1>
      <p style="font-size:14px;color:#525252;margin:0 0 18px;">${escapeHtml(input.eventTitle)} · Hosted by ${escapeHtml(input.hostName)}</p>
      <div style="border:1px solid #E5E5E5;border-radius:16px;padding:16px;background:#F6F6F5;margin-bottom:20px;">
        <p style="margin:0 0 4px;font-size:14px;font-weight:600;">${escapeHtml(dateLabel)} · ${escapeHtml(timeLabel)}</p>
        <p style="margin:0;font-size:14px;color:#404040;">${escapeHtml(input.locationName)}</p>
      </div>
      <p style="font-size:14px;line-height:1.55;color:#404040;margin:0 0 20px;">
        Hi ${escapeHtml(input.attendeeName)}, if a spot opens up we'll notify you automatically in queue order.
      </p>
      <a href="${escapeHtml(input.statusUrl)}" style="display:inline-block;background:#0A0A0A;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:9999px;">
        Check waitlist status
      </a>
    </div>
  `

  const result = await sendEmail({
    to: input.to,
    subject: `Waitlist #${input.position}: ${input.eventTitle}`,
    html,
    text: `You're #${input.position} on the waitlist for ${input.eventTitle} (${dateLabel}, ${timeLabel}). We'll email you automatically if a spot opens. Status: ${input.statusUrl}`,
  })

  if (!result.success) {
    console.warn('[waitlist-email] failed to send joined email:', result.error)
  }
}

export async function sendWaitlistOfferEmail(input: {
  to: string
  attendeeName: string
  eventTitle: string
  hostName: string
  startsAt: Date
  endsAt?: Date | null
  locationName: string
  amountCents: number
  claimUrl: string
  holdMinutes: number
}): Promise<void> {
  if (!process.env.RESEND_API_KEY) return

  const { dateLabel, timeLabel } = formatSgEventDateTime(input.startsAt, input.endsAt)
  const priceLabel = formatSgd(input.amountCents)
  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0A0A0A;background:#FFFFFF;">
      <p style="font-size:11px;font-family:monospace;letter-spacing:0.12em;text-transform:uppercase;color:#737373;margin:0 0 8px;">Spot Opened · ${input.holdMinutes}-Min Hold</p>
      <h1 style="font-size:24px;font-weight:600;letter-spacing:-0.02em;margin:0 0 6px;">Claim your spot now</h1>
      <p style="font-size:14px;color:#525252;margin:0 0 18px;">${escapeHtml(input.eventTitle)} · Hosted by ${escapeHtml(input.hostName)}</p>
      <div style="border:1px solid #E5E5E5;border-radius:16px;padding:16px;background:#F6F6F5;margin-bottom:20px;">
        <p style="margin:0 0 4px;font-size:14px;font-weight:600;">${escapeHtml(dateLabel)} · ${escapeHtml(timeLabel)}</p>
        <p style="margin:0 0 8px;font-size:14px;color:#404040;">${escapeHtml(input.locationName)}</p>
        <p style="margin:0;font-size:12px;color:#525252;">Ticket: ${escapeHtml(priceLabel)} (Card or PayNow) · Held exclusively for ${input.holdMinutes} minutes</p>
      </div>
      <p style="font-size:14px;line-height:1.55;color:#404040;margin:0 0 20px;">
        Hi ${escapeHtml(input.attendeeName)}, a spot just opened from the waitlist. Complete payment within ${input.holdMinutes} minutes or it passes automatically to the next person in line.
      </p>
      <a href="${escapeHtml(input.claimUrl)}" style="display:inline-block;background:#0A0A0A;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:9999px;">
        Claim &amp; Pay ${escapeHtml(priceLabel)}
      </a>
    </div>
  `

  const result = await sendEmail({
    to: input.to,
    subject: `A spot opened (${input.holdMinutes} min hold): ${input.eventTitle}`,
    html,
    text: `A spot opened for ${input.eventTitle} (${dateLabel}, ${timeLabel})! We're holding it for ${input.holdMinutes} minutes. Claim & pay ${priceLabel} here: ${input.claimUrl}`,
  })

  if (!result.success) {
    console.warn('[waitlist-email] failed to send offer email:', result.error)
  }
}
