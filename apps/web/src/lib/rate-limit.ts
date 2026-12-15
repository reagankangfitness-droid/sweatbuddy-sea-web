import { createHash } from 'node:crypto'
import { isIP } from 'node:net'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { NextResponse } from 'next/server'

// Production limits are shared across instances. PostgreSQL is the durable fallback
// when Redis is absent or unavailable; an unavailable backend never allows writes.
export const API_RATE_LIMITS = {
  auth: { maxRequests: 5, windowMs: 60_000, duration: '60 s' },
  api: { maxRequests: 30, windowMs: 60_000, duration: '60 s' },
  payment: { maxRequests: 10, windowMs: 60_000, duration: '60 s' },
  email: { maxRequests: 3, windowMs: 15 * 60_000, duration: '15 m' },
  upload: { maxRequests: 5, windowMs: 60_000, duration: '60 s' },
  uploadDaily: { maxRequests: 20, windowMs: 24 * 60 * 60_000, duration: '1 d' },
  report: { maxRequests: 5, windowMs: 10 * 60_000, duration: '10 m' },
} as const

export type RateLimitTier = keyof typeof API_RATE_LIMITS

const redis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      })
    : null

export const rateLimiters = Object.fromEntries(
  Object.entries(API_RATE_LIMITS).map(([tier, config]) => [
    tier,
    redis
      ? new Ratelimit({
          redis,
          limiter: Ratelimit.slidingWindow(config.maxRequests, config.duration),
          prefix: `rl:${tier}`,
          timeout: 1000,
        })
      : null,
  ]),
) as Record<RateLimitTier, Ratelimit | null>

const fallbackApiStore = new Map<string, { timestamps: number[]; windowMs: number }>()

function checkFallbackApiRateLimit(key: string, tier: RateLimitTier) {
  const { maxRequests, windowMs } = API_RATE_LIMITS[tier]
  const now = Date.now()
  // Bounded memory for development/test only; never used by production.
  if (fallbackApiStore.size > 10_000) {
    for (const [entryKey, entry] of fallbackApiStore) {
      if (!entry.timestamps.some((timestamp) => timestamp > now - entry.windowMs)) {
        fallbackApiStore.delete(entryKey)
      }
    }
    if (fallbackApiStore.size > 10_000) {
      return { success: false, limit: maxRequests, remaining: 0, reset: now + windowMs }
    }
  }
  const entry = fallbackApiStore.get(key) ?? { timestamps: [], windowMs }
  entry.timestamps = entry.timestamps.filter((timestamp) => timestamp > now - windowMs)
  const reset = entry.timestamps[0] ? entry.timestamps[0] + windowMs : now + windowMs
  if (entry.timestamps.length >= maxRequests) {
    return { success: false, limit: maxRequests, remaining: 0, reset }
  }
  entry.timestamps.push(now)
  fallbackApiStore.set(key, entry)
  return {
    success: true,
    limit: maxRequests,
    remaining: maxRequests - entry.timestamps.length,
    reset,
  }
}

export function getClientIp(request: Request): string {
  const trusted =
    process.env.VERCEL === '1' ||
    process.env.TRUST_PROXY_HEADERS === '1' ||
    process.env.NODE_ENV !== 'production'
  if (!trusted) return 'unknown'
  // Vercel overwrites forwarding headers. Self-hosted deployments must explicitly
  // trust a proxy which strips client-supplied forwarding headers.
  const value =
    (process.env.VERCEL === '1' ? request.headers.get('x-vercel-forwarded-for') : null) ||
    request.headers.get('x-forwarded-for') ||
    request.headers.get('x-real-ip') ||
    ''
  const ip = value.split(',')[0].trim().toLowerCase()
  return isIP(ip) ? ip : 'unknown'
}

async function checkDatabaseRateLimit(key: string, tier: RateLimitTier) {
  const { prisma } = await import('./prisma')
  const { maxRequests, windowMs } = API_RATE_LIMITS[tier]
  const now = Date.now()
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs)
  const reset = windowStart.getTime() + windowMs
  const expiresAt = new Date(reset)
  // One atomic upsert prevents parallel instances from exceeding a shared bucket.
  // Bounded indexed cleanup also retires identifiers that have stopped visiting.
  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    WITH cleanup AS (
      DELETE FROM security_rate_limits
      WHERE key IN (
        SELECT key FROM security_rate_limits
        WHERE expires_at < ${new Date(now - 24 * 60 * 60_000)} AND key <> ${key}
        ORDER BY expires_at LIMIT 20
      )
    )
    INSERT INTO security_rate_limits (key, window_start, count, expires_at)
    VALUES (${key}, ${windowStart}, 1, ${expiresAt})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN security_rate_limits.window_start = EXCLUDED.window_start
        THEN LEAST(security_rate_limits.count + 1, ${maxRequests + 1}) ELSE 1 END,
      window_start = EXCLUDED.window_start,
      expires_at = EXCLUDED.expires_at
    RETURNING count
  `
  if (rows.length !== 1 || !Number.isInteger(rows[0].count)) {
    throw new Error('Invalid rate limit response')
  }
  return {
    success: rows[0].count <= maxRequests,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - rows[0].count),
    reset,
  }
}

export async function checkApiRateLimit(
  request: Request,
  tier: RateLimitTier = 'api',
  identifier?: string,
): Promise<NextResponse | null> {
  // Hash identifiers so raw IP addresses and recipient emails are not stored.
  const key = createHash('sha256')
    .update(`${tier}:${identifier || getClientIp(request)}`)
    .digest('hex')
  const limiter = rateLimiters[tier]
  let result
  try {
    if (limiter) {
      try {
        const redisResult = await limiter.limit(key)
        // Upstash reports timeouts as success=true; never accept that fail-open result.
        result =
          redisResult.reason === 'timeout' ? await checkDatabaseRateLimit(key, tier) : redisResult
      } catch {
        result = await checkDatabaseRateLimit(key, tier)
      }
    } else if (process.env.NODE_ENV === 'production') {
      result = await checkDatabaseRateLimit(key, tier)
    } else {
      result = checkFallbackApiRateLimit(key, tier)
    }
  } catch {
    console.error('[rate-limit] Durable backend unavailable')
    return NextResponse.json(
      { error: 'This action is temporarily unavailable. Please try again shortly.' },
      { status: 503, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } },
    )
  }
  if (!result.success) {
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))),
          'X-RateLimit-Limit': String(result.limit),
          'X-RateLimit-Remaining': String(result.remaining),
          'X-RateLimit-Reset': String(result.reset),
          'Cache-Control': 'no-store',
        },
      },
    )
  }
  return null
}

// ============================================================
// In-memory rate limiting (for AI endpoints)
// ============================================================

/**
 * Simple in-memory rate limiter for serverless AI endpoints.
 * Tracks requests per user with a sliding window.
 * State resets on cold start. Use only for non-security UX hints; API writes
 * must use the shared async checkApiRateLimit above.
 */

interface RateLimitEntry {
  timestamps: number[]
}

const store = new Map<string, RateLimitEntry>()

// Clean up stale entries every 5 minutes
const CLEANUP_INTERVAL = 5 * 60 * 1000
let lastCleanup = Date.now()

function cleanup(windowMs: number) {
  const now = Date.now()
  if (now - lastCleanup < CLEANUP_INTERVAL) return
  lastCleanup = now
  const cutoff = now - windowMs
  for (const [key, entry] of store) {
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff)
    if (entry.timestamps.length === 0) store.delete(key)
  }
}

interface RateLimitResult {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number | null
}

/**
 * Check rate limit for a user + endpoint combination.
 * @param userId - Unique user identifier
 * @param endpoint - Endpoint name (e.g. 'ai/plan')
 * @param maxRequests - Max requests allowed in the window
 * @param windowMs - Time window in milliseconds
 */
export function checkRateLimit(
  userId: string,
  endpoint: string,
  maxRequests: number,
  windowMs: number,
): RateLimitResult {
  cleanup(windowMs)

  const key = `${userId}:${endpoint}`
  const now = Date.now()
  const cutoff = now - windowMs

  let entry = store.get(key)
  if (!entry) {
    entry = { timestamps: [] }
    store.set(key, entry)
  }

  // Remove expired timestamps
  entry.timestamps = entry.timestamps.filter((t) => t > cutoff)

  if (entry.timestamps.length >= maxRequests) {
    const oldestInWindow = entry.timestamps[0]
    const retryAfterMs = oldestInWindow + windowMs - now
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    }
  }

  entry.timestamps.push(now)
  return {
    allowed: true,
    remaining: maxRequests - entry.timestamps.length,
    retryAfterSeconds: null,
  }
}
