import { Resend } from 'resend'

// Lazy initialization of Resend client
let resendClient: Resend | null = null

function getResendClient(): Resend {
  if (!resendClient) {
    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey) {
      throw new Error('RESEND_API_KEY is not configured')
    }
    resendClient = new Resend(apiKey)
  }
  return resendClient
}

// Default sender (respects EMAIL_FROM env var; falls back to Resend sandbox if custom domain is paused/unverified)
const DEFAULT_FROM = process.env.EMAIL_FROM?.trim() || 'SweatBuddies <noreply@sweatbuddies.co>'
const RESEND_SANDBOX_FROM = 'SweatBuddies <onboarding@resend.dev>'

export interface SendEmailOptions {
  to: string | string[]
  subject: string
  html: string
  text?: string
  from?: string
  replyTo?: string
  tags?: Array<{ name: string; value: string }>
  idempotencyKey?: string
}

export interface SendEmailResult {
  success: boolean
  messageId?: string
  error?: string
}

/**
 * Send an email using Resend
 */
export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  try {
    const resend = getResendClient()
    const primaryFrom = options.from || DEFAULT_FROM
    const payload = {
      to: Array.isArray(options.to) ? options.to : [options.to],
      subject: options.subject,
      html: options.html,
      text: options.text,
      replyTo: options.replyTo,
      tags: options.tags,
    }

    const { data, error } = await resend.emails.send(
      {
        ...payload,
        from: primaryFrom,
      },
      { idempotencyKey: options.idempotencyKey },
    )

    if (error) {
      const domainNotVerified =
        /domain is not verified/i.test(error.message) && primaryFrom !== RESEND_SANDBOX_FROM

      if (domainNotVerified) {
        const fallback = await resend.emails.send(
          {
            ...payload,
            from: RESEND_SANDBOX_FROM,
          },
          {
            idempotencyKey: options.idempotencyKey
              ? `${options.idempotencyKey}:sandbox`
              : undefined,
          },
        )
        if (fallback.error) {
          return { success: false, error: fallback.error.message }
        }
        return { success: true, messageId: fallback.data?.id }
      }

      return { success: false, error: error.message }
    }

    return { success: true, messageId: data?.id }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }
  }
}

/**
 * Send a batch of emails
 */
export async function sendBatchEmails(emails: SendEmailOptions[]): Promise<SendEmailResult[]> {
  const results: SendEmailResult[] = []

  // Resend has rate limits, so we process in batches
  const batchSize = 10
  for (let i = 0; i < emails.length; i += batchSize) {
    const batch = emails.slice(i, i + batchSize)
    const batchResults = await Promise.all(batch.map(sendEmail))
    results.push(...batchResults)

    // Small delay between batches to respect rate limits
    if (i + batchSize < emails.length) {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }

  return results
}

// Email template helpers — always format in Asia/Singapore timezone
const EMAIL_TIMEZONE = 'Asia/Singapore'

export function formatDate(date: Date | string): string {
  const parsed = new Date(date)
  if (isNaN(parsed.getTime())) return 'Date unavailable'
  return parsed.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: EMAIL_TIMEZONE,
  })
}

export function formatTime(date: Date | string): string {
  const parsed = new Date(date)
  if (isNaN(parsed.getTime())) return 'Date unavailable'
  return parsed.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: EMAIL_TIMEZONE,
  })
}

export function formatDateTime(date: Date | string): string {
  const parsed = new Date(date)
  if (isNaN(parsed.getTime())) return 'Date unavailable'
  return `${formatDate(parsed)} at ${formatTime(parsed)}`
}

/**
 * Generate Google Calendar link
 */
export function generateCalendarLink(params: {
  title: string
  description?: string
  location?: string
  startTime: Date | string
  endTime?: Date | string
}): string {
  const { title, description, location, startTime, endTime } = params

  const start = new Date(startTime)
  const end = endTime ? new Date(endTime) : new Date(start.getTime() + 60 * 60 * 1000) // Default 1 hour

  const formatForCalendar = (date: Date) => date.toISOString().replace(/-|:|\.\d{3}/g, '')

  const url = new URL('https://calendar.google.com/calendar/render')
  url.searchParams.set('action', 'TEMPLATE')
  url.searchParams.set('text', title)
  url.searchParams.set('dates', `${formatForCalendar(start)}/${formatForCalendar(end)}`)
  if (description) url.searchParams.set('details', description)
  if (location) url.searchParams.set('location', location)

  return url.toString()
}

/**
 * Generate Google Maps link
 */
export function generateMapsLink(params: {
  address?: string
  latitude?: number
  longitude?: number
}): string {
  const { address, latitude, longitude } = params

  if (latitude && longitude) {
    return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
  }

  if (address) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
  }

  return ''
}
