// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { HostLoginForm } from '@/components/host/HostLoginForm'
import { POST as adminLogin } from '@/app/api/admin/login/route'
import { POST as requestLink } from '@/app/api/host/auth/request/route'
import { POST as uploadCover } from '@/app/api/host/upload-cover/route'
import { getAuthOrigin } from '@/lib/auth-origin'

const mocks = vi.hoisted(() => ({
  limit: vi.fn(),
  host: vi.fn(),
  send: vi.fn(),
  sign: vi.fn(() => 'signed-test-link'),
  upload: vi.fn(),
  verifyPassword: vi.fn(),
}))
vi.mock('@/lib/rate-limit', () => ({ checkApiRateLimit: mocks.limit }))
vi.mock('@/lib/host-auth', () => ({
  getCurrentHost: mocks.host,
  createHostMagicToken: mocks.sign,
  sanitizeAccountNextPath: (next?: string) => next ?? '/host/new',
}))
vi.mock('@/lib/email', () => ({ sendEmail: mocks.send }))
vi.mock('@/lib/admin-auth', () => ({
  ADMIN_COOKIE_NAME: 'sb_admin_session',
  isAdminConfigured: () => true,
  verifyAdminPassword: mocks.verifyPassword,
  createAdminSessionToken: () => 'signed-admin-session',
  getAdminCookieOptions: () => ({ httpOnly: true, sameSite: 'lax', secure: true, path: '/' }),
}))
vi.mock('uploadthing/server', () => ({
  UTApi: class {
    uploadFiles = mocks.upload
  },
}))

const linkRequest = (next?: string) =>
  new NextRequest('https://www.sweatbuddies.co/api/host/auth/request', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-host': 'untrusted.invalid',
      host: 'untrusted.invalid',
    },
    body: JSON.stringify({ email: 'host@example.invalid', next }),
  })
const uploadRequest = (file: File) => {
  const form = new FormData()
  form.set('file', file)
  return new NextRequest('https://www.sweatbuddies.co/api/host/upload-cover', {
    method: 'POST',
    body: form,
  })
}

describe('authentication and upload access controls', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.limit.mockResolvedValue(null)
    mocks.host.mockResolvedValue({ id: 'host-test' })
    mocks.send.mockResolvedValue({ success: true })
    mocks.upload.mockResolvedValue({ data: { ufsUrl: 'https://utfs.io/example.jpg' } })
    vi.stubEnv('UPLOADTHING_TOKEN', 'test-upload-token')
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://www.sweatbuddies.co')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('throttles admin guesses before parsing or verifying passwords', async () => {
    mocks.limit.mockResolvedValue(NextResponse.json({ error: 'limited' }, { status: 429 }))
    const request = new NextRequest('https://example.invalid/api/admin/login', {
      method: 'POST',
      body: '{"password":"wrong"}',
    })
    const json = vi.spyOn(request, 'json')
    expect((await adminLogin(request)).status).toBe(429)
    expect(json).not.toHaveBeenCalled()
    expect(mocks.verifyPassword).not.toHaveBeenCalled()
  })

  it('limits sign-in mail by IP before sending', async () => {
    mocks.limit.mockResolvedValue(NextResponse.json({ error: 'limited' }, { status: 429 }))
    expect((await requestLink(linkRequest())).status).toBe(429)
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it('limits sign-in mail for one recipient across different callers', async () => {
    mocks.limit
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(NextResponse.json({ error: 'limited' }, { status: 429 }))
    expect((await requestLink(linkRequest())).status).toBe(429)
    expect(mocks.limit).toHaveBeenLastCalledWith(
      expect.anything(),
      'email',
      'magic-link:host@example.invalid',
    )
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it('uses a canonical sign-in origin rather than request host headers', async () => {
    const response = await requestLink(linkRequest())
    expect(response.status).toBe(200)
    expect(mocks.send.mock.calls[0][0].text).toContain(
      'https://www.sweatbuddies.co/host/verify?token=',
    )
    expect(mocks.send.mock.calls[0][0].text).not.toContain('untrusted.invalid')
    expect(await response.json()).not.toHaveProperty('devLoginUrl')
  })

  it('explains that a publish link will publish the reviewed session in the same browser', async () => {
    await requestLink(linkRequest('/host/new?autopublish=1&draft=review-a'))
    const publish = mocks.send.mock.calls[0][0]
    expect(publish.subject).toContain('Publish')
    expect(publish.html).toContain('Sign in and publish')
    expect(publish.text).toContain('same browser')
    expect(publish.text).toContain('20 minutes')
    await requestLink(linkRequest('/host/new'))
    expect(mocks.send.mock.calls[1][0].html).not.toContain('Sign in and publish')
  })

  it('identifies pass sign-in links without suggesting a guest needs to host', async () => {
    await requestLink(linkRequest('/me?view=waitlist'))
    const email = mocks.send.mock.calls[0][0]
    expect(email.subject).toBe('Open your SweatBuddies passes')
    expect(email.html).toContain('Open my passes')
    expect(email.text).toContain('waitlist')
    expect(email.text).toContain('20 minutes')
    expect(email.text).not.toContain('host workspace')
  })

  it.each([
    ['/me/passport', 'Booking email', 'session stamps'],
    ['/me/passport?stamp=event-1', 'Booking email', 'session stamps'],
    ['/me/passport?month=2026-12&view=hosted&stamp=event-2', 'Organiser email', 'host stamps'],
  ])(
    'uses passport sign-in copy and preserves the return path for %s',
    async (next, label, detail) => {
      const form = renderToStaticMarkup(createElement(HostLoginForm, { variant: 'passes', next }))
      expect(form).toContain(label)
      expect(form).toContain('private IRL Passport')
      expect((await requestLink(linkRequest(next))).status).toBe(200)
      expect(mocks.sign).toHaveBeenCalledWith(expect.objectContaining({ next }))
      expect(mocks.send).toHaveBeenCalledOnce()
      const email = mocks.send.mock.calls[0][0]
      expect(email.subject).toBe('Open your SweatBuddies IRL Passport')
      expect(email.html).toContain('Open my IRL Passport')
      for (const body of [email.html, email.text]) {
        expect(body).toContain(detail)
        expect(body).toContain('20 minutes')
        expect(body).toContain('https://www.sweatbuddies.co/host/verify?token=signed-test-link')
        expect(body).not.toContain('host workspace')
        expect(body).not.toContain('event-')
      }
    },
  )

  it('keeps the default host sign-in copy for a regular workspace link', async () => {
    await requestLink(linkRequest('/host?view=past'))
    const email = mocks.send.mock.calls[0][0]
    expect(email.subject).toBe('Sign in to SweatBuddies Host')
    expect(email.text).toContain('host workspace')
    expect(email.html).not.toContain('IRL Passport')
  })

  it('uses a safe production fallback and rejects insecure configured email origins', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '')
    expect(getAuthOrigin('https://untrusted.invalid/request')).toBe('https://www.sweatbuddies.co')
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://untrusted.invalid')
    expect(() => getAuthOrigin('https://untrusted.invalid')).toThrow()
  })

  it('rejects anonymous uploads before consuming their body', async () => {
    mocks.host.mockResolvedValue(null)
    const req = uploadRequest(
      new File([new Uint8Array([0xff, 0xd8, 0xff, ...Array(12).fill(0)])], 'cover.jpg', {
        type: 'image/jpeg',
      }),
    )
    expect((await uploadCover(req)).status).toBe(401)
    expect(req.bodyUsed).toBe(false)
    expect(mocks.upload).not.toHaveBeenCalled()
  })

  it('applies a host’s daily upload quota before consuming the body', async () => {
    mocks.limit
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(NextResponse.json({ error: 'limited' }, { status: 429 }))
    const req = uploadRequest(new File(['data'], 'cover.jpg', { type: 'image/jpeg' }))
    expect((await uploadCover(req)).status).toBe(429)
    expect(req.bodyUsed).toBe(false)
    expect(mocks.limit).toHaveBeenLastCalledWith(req, 'uploadDaily', 'host:host-test')
    expect(mocks.upload).not.toHaveBeenCalled()
  })

  it('allows an authenticated host to upload a valid small image', async () => {
    const req = uploadRequest(
      new File([new Uint8Array([0xff, 0xd8, 0xff, ...Array(12).fill(0)])], 'cover.jpg', {
        type: 'image/jpeg',
      }),
    )
    const response = await uploadCover(req)
    expect(response.status).toBe(200)
    expect(mocks.upload).toHaveBeenCalledOnce()
    expect(await response.json()).toEqual({ ok: true, url: 'https://utfs.io/example.jpg' })
  })

  it('rejects oversized multipart bodies before file parsing', async () => {
    const req = new NextRequest('https://example.invalid/api/host/upload-cover', {
      method: 'POST',
      headers: {
        'content-type': 'multipart/form-data; boundary=test',
        'content-length': '9999999',
      },
      body: '--test',
    })
    expect((await uploadCover(req)).status).toBe(413)
    expect(req.bodyUsed).toBe(false)
    expect(mocks.upload).not.toHaveBeenCalled()
  })
})
