import { randomBytes } from 'crypto'

export const DEFAULT_PLATFORM_FEE_BPS = 500 // 5.00% platform fee on Stripe Connect paid events

/**
 * Extract the best-effort client IP from reverse-proxy headers for immutable
 * digital waiver audit logging.
 */
export function extractClientIp(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first.slice(0, 80)
  }
  const realIp = request.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp.slice(0, 80)
  return null
}

/**
 * Compute Stripe Connect application fee in cents.
 * Clamps cleanly so application_fee_amount is always strictly less than amountCents.
 */
export function computePlatformFeeCents(
  amountCents: number,
  feeBps: number = Number(process.env.STRIPE_PLATFORM_FEE_BPS ?? DEFAULT_PLATFORM_FEE_BPS),
): number {
  if (!Number.isFinite(amountCents) || amountCents <= 0) return 0
  const safeBps = Number.isFinite(feeBps) ? Math.max(0, Math.min(2500, feeBps)) : DEFAULT_PLATFORM_FEE_BPS
  const raw = Math.round((amountCents * safeBps) / 10000)
  return Math.min(raw, Math.max(0, amountCents - 1))
}

/**
 * Parse a QR scan payload (either a full ticket URL like
 * `https://.../e/slug/ticket/SB-AB12CD` or a bare code `SB-AB12CD`).
 */
export function extractTicketCodeFromQrPayload(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  const directMatch = trimmed.match(/\b(SB-[A-Z0-9]{4,12})\b/i)
  if (directMatch) {
    return directMatch[1].toUpperCase()
  }

  try {
    const url = new URL(trimmed)
    const parts = url.pathname.split('/').filter(Boolean)
    const ticketIdx = parts.findIndex((p) => p.toLowerCase() === 'ticket')
    if (ticketIdx !== -1 && parts[ticketIdx + 1]) {
      const candidate = parts[ticketIdx + 1].trim().toUpperCase()
      if (/^[A-Z0-9-]{4,32}$/.test(candidate)) {
        return candidate
      }
    }
  } catch {
    // Not a URL
  }

  return null
}

/**
 * Cryptographically strong opaque token for shareable Pacer / Co-Host Door Check-In links.
 */
export function generateDoorToken(): string {
  return randomBytes(24).toString('hex')
}
