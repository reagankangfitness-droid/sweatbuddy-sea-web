export const VIBE_TAG_OPTIONS = [
  { slug: 'solo-friendly', label: 'Solo-friendly' },
  { slug: 'started-on-time', label: 'Started on time' },
  { slug: 'beginner-safe', label: 'Beginner-safe' },
  { slug: 'great-pacing', label: 'Great pacing' },
] as const

export type VibeTagSlug = (typeof VIBE_TAG_OPTIONS)[number]['slug']

const VIBE_TAG_LABEL_MAP: Record<string, string> = Object.fromEntries(
  VIBE_TAG_OPTIONS.map((t) => [t.slug, t.label]),
)

export function getVibeTagLabel(slug: string): string {
  return VIBE_TAG_LABEL_MAP[slug] ?? slug
}

export const SAFETY_REPORT_REASONS = [
  { value: 'safety_concern', label: 'Physical or venue safety concern' },
  { value: 'fake_or_bot', label: 'Suspicious / fake host or bot' },
  { value: 'harassment', label: 'Harassment or inappropriate behavior' },
  { value: 'no_show_host', label: "Host didn't show up" },
  { value: 'other', label: 'Other safety or trust concern' },
] as const

export type SafetyReportReason = (typeof SAFETY_REPORT_REASONS)[number]['value']

export function getSafetyReasonLabel(value: string): string {
  return SAFETY_REPORT_REASONS.find((r) => r.value === value)?.label ?? value
}

export function sanitizeInstagramHandle(raw: string | null | undefined): string | null {
  if (!raw) return null
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/^@+/, '')
    .replace(/[/?#].*$/, '')
    .replace(/[^a-zA-Z0-9._]/g, '')
    .slice(0, 80)
  return cleaned || null
}

/**
 * Normalizes a Strava club/athlete URL or handle (e.g. "strava.com/clubs/fastfree",
 * "clubs/fastfree", "https://www.strava.com/athletes/12345") into a safe HTTPS URL.
 */
export function sanitizeStravaUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  let candidate = trimmed
  if (/^https?:\/\//i.test(candidate)) {
    // use as-is for URL parsing
  } else if (/^(www\.)?strava\.com\//i.test(candidate)) {
    candidate = `https://${candidate}`
  } else if (/^(clubs|athletes)\//i.test(candidate)) {
    candidate = `https://www.strava.com/${candidate}`
  } else {
    const slug = candidate.replace(/^@+/, '').replace(/[^a-zA-Z0-9._-]/g, '')
    if (!slug) return null
    candidate = `https://www.strava.com/clubs/${slug}`
  }

  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    const host = parsed.hostname.toLowerCase()
    if (host !== 'strava.com' && host !== 'www.strava.com') return null
    const cleanPath = parsed.pathname.replace(/\/+$/, '')
    if (!cleanPath || cleanPath === '/') return null
    return `https://www.strava.com${cleanPath}`.slice(0, 250)
  } catch {
    return null
  }
}

export function formatStravaShortLabel(url: string): string {
  try {
    const parsed = new URL(url)
    const parts = parsed.pathname.split('/').filter(Boolean)
    if (parts[0] === 'clubs' && parts[1]) return `Strava · ${parts[1]}`
    if (parts[0] === 'athletes') return 'Strava athlete'
    return 'Strava'
  } catch {
    return 'Strava'
  }
}

export type HostVerificationReason = 'admin' | 'stripe_kyc' | 'irl_track_record' | null

export interface HostTrustSummary {
  hostId: string
  isVerified: boolean
  verificationReason: HostVerificationReason
  verificationLabel: string | null
  instagram: string | null
  stravaUrl: string | null
  stripeChargesEnabled: boolean
  sessionsHosted: number
  completedSessionsWithCheckins: number
  totalCheckedIn: number
  feedbackCount: number
  wouldJoinAgainPct: number | null
  topVibeTags: Array<{ slug: string; label: string; count: number }>
  openSafetyReports: number
}
