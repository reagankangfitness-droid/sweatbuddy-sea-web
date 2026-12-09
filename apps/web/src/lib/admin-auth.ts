import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import type { NextRequest } from 'next/server'

export const ADMIN_COOKIE_NAME = 'sb_admin_session'
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14 // 14 days

function getConfiguredPassword(): string | null {
  return (
    process.env.ADMIN_PASSWORD?.trim() ||
    process.env.ADMIN_SECRET?.trim() ||
    process.env.ADMIN_SECRET_KEY?.trim() ||
    null
  )
}

function getSigningSecret(): string | null {
  return (
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.ADMIN_SECRET_KEY?.trim() ||
    process.env.ADMIN_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    null
  )
}

function safeEqual(a: string, b: string): boolean {
  const hashA = createHash('sha256').update(a).digest()
  const hashB = createHash('sha256').update(b).digest()
  return timingSafeEqual(hashA, hashB)
}

export function isAdminConfigured(): boolean {
  return Boolean(getConfiguredPassword() && getSigningSecret())
}

export function verifyAdminPassword(input: string): boolean {
  const expected = getConfiguredPassword()
  if (!expected || !input) return false
  return safeEqual(input.trim(), expected)
}

export function createAdminSessionToken(): string {
  const secret = getSigningSecret()
  if (!secret) {
    throw new Error('Admin authentication is not configured (set ADMIN_PASSWORD).')
  }
  const issuedAt = String(Date.now())
  const payload = `admin:${issuedAt}`
  const signature = createHmac('sha256', secret).update(payload).digest('hex')
  return `${payload}.${signature}`
}

export function verifyAdminSessionToken(token: string | undefined | null): boolean {
  if (!token) return false
  const secret = getSigningSecret()
  if (!secret) return false

  const dotIndex = token.lastIndexOf('.')
  if (dotIndex <= 0) return false

  const payload = token.slice(0, dotIndex)
  const signature = token.slice(dotIndex + 1)

  if (!payload.startsWith('admin:')) return false
  const issuedAt = Number(payload.slice('admin:'.length))
  if (!Number.isFinite(issuedAt)) return false
  if (Date.now() - issuedAt > SESSION_TTL_MS || Date.now() + 60_000 < issuedAt) {
    return false
  }

  const expectedSignature = createHmac('sha256', secret).update(payload).digest('hex')
  return safeEqual(signature, expectedSignature)
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies()
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value
  return verifyAdminSessionToken(token)
}

export async function isAdminRequestAuthorized(request?: NextRequest): Promise<boolean> {
  if (request) {
    const headerSecret = request.headers.get('x-admin-secret')
    if (headerSecret && verifyAdminPassword(headerSecret)) {
      return true
    }
    const cookieToken = request.cookies.get(ADMIN_COOKIE_NAME)?.value
    if (verifyAdminSessionToken(cookieToken)) {
      return true
    }
  }
  return isAdminAuthenticated()
}

export function getAdminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  }
}
