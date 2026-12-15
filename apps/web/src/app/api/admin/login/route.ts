import { NextRequest, NextResponse } from 'next/server'
import { checkApiRateLimit } from '@/lib/rate-limit'
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  getAdminCookieOptions,
  isAdminConfigured,
  verifyAdminPassword,
} from '@/lib/admin-auth'

export async function POST(request: NextRequest) {
  try {
    const limited = await checkApiRateLimit(request, 'auth')
    if (limited) return limited

    if (!isAdminConfigured()) {
      return NextResponse.json(
        { error: 'Admin password is not configured on the server.' },
        { status: 503 },
      )
    }

    const body = await request.json().catch(() => null)
    const password =
      typeof body?.password === 'string' && body.password.length <= 1024 ? body.password : ''

    if (!verifyAdminPassword(password)) {
      return NextResponse.json({ error: 'Invalid admin password.' }, { status: 401 })
    }

    const token = createAdminSessionToken()
    const response = NextResponse.json({ ok: true })
    response.cookies.set(ADMIN_COOKIE_NAME, token, getAdminCookieOptions())
    return response
  } catch (error) {
    console.error('[admin/login] error:', error)
    return NextResponse.json({ error: 'Unable to sign in.' }, { status: 500 })
  }
}
