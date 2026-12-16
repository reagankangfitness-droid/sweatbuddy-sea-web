import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'

export const HOST_COOKIE_NAME = 'sb_host_session'
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30 // 30 days
const MAGIC_LINK_TTL_MS = 1000 * 60 * 20 // 20 minutes

function getSigningSecret(): string {
  const secret =
    process.env.HOST_SESSION_SECRET?.trim() ||
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.ADMIN_SECRET_KEY?.trim() ||
    process.env.ADMIN_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim()

  if (!secret) {
    throw new Error('Host session signing secret is not configured.')
  }
  return secret
}

function safeEqual(a: string, b: string): boolean {
  const hashA = createHash('sha256').update(a).digest()
  const hashB = createHash('sha256').update(b).digest()
  return timingSafeEqual(hashA, hashB)
}

function sign(payload: string): string {
  return createHmac('sha256', getSigningSecret()).update(payload).digest('base64url')
}

export interface HostMagicPayload {
  email: string
  name?: string
  clubName?: string
  next?: string
  exp: number
}

export function sanitizeAccountNextPath(next: string | null | undefined): string {
  if (!next) return '/host/new'
  const trimmed = next.trim()
  if (
    trimmed === '/host' ||
    trimmed.startsWith('/host/') ||
    trimmed.startsWith('/host?') ||
    trimmed === '/me' ||
    trimmed.startsWith('/me/') ||
    trimmed.startsWith('/me?') ||
    /^\/e\/[a-zA-Z0-9-]+\/ticket\/[a-zA-Z0-9-]+(?:#feedback)?$/.test(trimmed)
  ) {
    return trimmed
  }
  return '/host/new'
}

export function slugifyHostHandle(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

export async function allocateUniqueHostHandle(seed: string): Promise<string> {
  const base = slugifyHostHandle(seed) || 'sweatbuddy'
  const existing = await prisma.host.findUnique({
    where: { handle: base },
    select: { id: true },
  })
  if (!existing) return base

  for (let i = 2; i <= 20; i++) {
    const candidate = `${base}-${i}`
    const conflict = await prisma.host.findUnique({
      where: { handle: candidate },
      select: { id: true },
    })
    if (!conflict) return candidate
  }
  return `${base}-${Math.floor(1000 + Math.random() * 9000)}`
}

export function createHostMagicToken(input: {
  email: string
  name?: string
  clubName?: string
  next?: string
}): string {
  const payloadObj: HostMagicPayload = {
    email: input.email.trim().toLowerCase(),
    name: input.name?.trim() || undefined,
    clubName: input.clubName?.trim() || undefined,
    next: sanitizeAccountNextPath(input.next),
    exp: Date.now() + MAGIC_LINK_TTL_MS,
  }
  const encoded = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url')
  const sig = sign(`magic:${encoded}`)
  return `${encoded}.${sig}`
}

export function verifyHostMagicToken(token: string | null | undefined): HostMagicPayload | null {
  if (!token) return null
  const dot = token.lastIndexOf('.')
  if (dot <= 0) return null
  const encoded = token.slice(0, dot)
  const sig = token.slice(dot + 1)

  try {
    const expected = sign(`magic:${encoded}`)
    if (!safeEqual(sig, expected)) return null
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as HostMagicPayload
    if (!parsed?.email || typeof parsed.exp !== 'number') return null
    if (Date.now() > parsed.exp) return null
    return parsed
  } catch {
    return null
  }
}

export function createHostSessionToken(hostId: string): string {
  const payload = `host:${hostId}:${Date.now()}`
  const sig = sign(payload)
  return `${payload}.${sig}`
}

export function verifyHostSessionToken(token: string | null | undefined): string | null {
  if (!token) return null
  const dot = token.lastIndexOf('.')
  if (dot <= 0) return null
  const payload = token.slice(0, dot)
  const sig = token.slice(dot + 1)

  try {
    const expected = sign(payload)
    if (!safeEqual(sig, expected)) return null
    const parts = payload.split(':')
    if (parts.length !== 3 || parts[0] !== 'host') return null
    const hostId = parts[1]
    const issuedAt = Number(parts[2])
    if (!hostId || !Number.isFinite(issuedAt)) return null
    if (Date.now() - issuedAt > SESSION_TTL_MS || Date.now() + 60_000 < issuedAt) {
      return null
    }
    return hostId
  } catch {
    return null
  }
}

export function getHostCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  }
}

export async function getCurrentHost(request?: NextRequest) {
  let token: string | undefined
  if (request) {
    token = request.cookies.get(HOST_COOKIE_NAME)?.value
  } else {
    const cookieStore = await cookies()
    token = cookieStore.get(HOST_COOKIE_NAME)?.value
  }

  const hostId = verifyHostSessionToken(token)
  if (!hostId) return null

  return prisma.host.findUnique({
    where: { id: hostId },
    select: {
      id: true,
      email: true,
      name: true,
      clubName: true,
      handle: true,
      bio: true,
      instagram: true,
      stravaUrl: true,
      homeArea: true,
      phone: true,
      isVerified: true,
      verifiedAt: true,
      stripeAccountId: true,
      stripeChargesEnabled: true,
    },
  })
}
