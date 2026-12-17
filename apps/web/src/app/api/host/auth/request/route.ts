import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { sendEmail } from '@/lib/email'
import { createHostMagicToken, sanitizeAccountNextPath } from '@/lib/host-auth'
import { getAuthOrigin } from '@/lib/auth-origin'
import { checkApiRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'

const requestSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  name: z.string().trim().max(100).optional(),
  clubName: z.string().trim().max(120).optional(),
  next: z.string().trim().max(200).optional(),
})

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export async function POST(request: NextRequest) {
  const ipLimit = await checkApiRateLimit(request, 'auth')
  if (ipLimit) return ipLimit

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const parsed = requestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid sign-in details.' },
      { status: 400 },
    )
  }

  const email = parsed.data.email.toLowerCase()
  const recipientLimit = await checkApiRateLimit(request, 'email', `magic-link:${email}`)
  if (recipientLimit) return recipientLimit

  const nextPath = sanitizeAccountNextPath(parsed.data.next)

  const token = createHostMagicToken({
    email,
    name: parsed.data.name,
    clubName: parsed.data.clubName,
    next: nextPath,
  })

  const isDev = process.env.NODE_ENV !== 'production'
  const origin = getAuthOrigin(request.url)
  const verifyUrl = `${origin}/host/verify?token=${encodeURIComponent(token)}`

  const greetingName = parsed.data.name?.trim()
    ? `Hi ${escapeHtml(parsed.data.name.trim())},`
    : 'Hi there,'

  const copy = signInCopy(nextPath)

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#F6F6F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0A0A0A;">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid rgba(10,10,10,0.1);border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 20px;background:#000000;border-bottom:1px solid rgba(255,255,255,0.1);">
          <p style="margin:0 0 8px;font-size:11px;letter-spacing:0.12em;text-transform:lowercase;color:#F4EB7A;font-family:monospace;">sweatbuddies</p>
          <h1 style="margin:0;font-size:22px;line-height:1.25;letter-spacing:-0.02em;color:#F4EB7A;">${copy.heading}</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:24px 28px 28px;">
          <p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#262626;">${greetingName}</p>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.55;color:#404040;">
            ${copy.message}
          </p>
          <a href="${escapeHtml(verifyUrl)}" style="display:inline-block;padding:12px 24px;background:#F4EB7A;color:#000000;text-decoration:none;border-radius:999px;font-size:14px;font-weight:700;">
            ${copy.button}
          </a>
          <p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#737373;">
            If you didn't request this link, you can safely ignore this email.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`

  const text = [
    copy.textTitle,
    '',
    copy.textMessage ?? copy.message,
    verifyUrl,
    '',
    'If you did not request this link, you can safely ignore this email.',
  ].join('\n')

  const emailResult = await sendEmail({
    to: email,
    subject: copy.subject,
    html,
    text,
    tags: [{ name: 'type', value: 'host_magic_link' }],
  })

  if (!emailResult.success && !isDev) {
    console.error('[host-auth] Failed to send magic link email:', emailResult.error)
    const isSandboxLimit =
      typeof emailResult.error === 'string' &&
      /only send testing emails to your own email address/i.test(emailResult.error)
    return NextResponse.json(
      {
        error: isSandboxLimit
          ? 'Email domain is currently paused in Resend sandbox mode. Sign in with the Resend account owner email, or verify your domain at resend.com/domains to enable all emails.'
          : 'Unable to send sign-in email right now. Please try again in a moment.',
      },
      { status: 503 },
    )
  }

  return NextResponse.json({
    ok: true,
    emailSent: emailResult.success,
    ...(isDev ? { devLoginUrl: verifyUrl } : {}),
  })
}

function signInCopy(nextPath: string) {
  const [path, query] = nextPath.split('?')
  if (path === '/me/passport') {
    const hosted = new URLSearchParams(query).get('view') === 'hosted'
    return {
      subject: 'Open your SweatBuddies IRL Passport',
      heading: 'Your IRL Passport',
      textTitle: 'Your SweatBuddies IRL Passport',
      button: 'Open my IRL Passport',
      message: hosted
        ? 'Sign in to see your host stamps, hosting hours and returning guests. This link expires in 20 minutes.'
        : 'Sign in to see your session stamps and time spent together. This link expires in 20 minutes.',
    }
  }
  if (nextPath.startsWith('/host/new?autopublish=1&draft=')) {
    return {
      subject: 'Publish your SweatBuddies session',
      heading: 'Publish your session',
      textTitle: 'Publish your SweatBuddies session',
      button: 'Sign in and publish',
      message:
        'Open this link in the same browser and on the same device where you reviewed your draft. It will sign you in and publish the session you reviewed. The link expires in 20 minutes.',
    }
  }
  if (nextPath === '/me' || nextPath.startsWith('/me?view=') || nextPath.startsWith('/e/')) {
    return {
      subject: 'Open your SweatBuddies passes',
      heading: 'Your sign-in link',
      textTitle: 'Your SweatBuddies passes',
      button: 'Open my passes',
      message:
        'Open this link to see your QR passes, waitlist and past sessions. The link expires in 20 minutes.',
    }
  }
  return {
    subject: 'Sign in to SweatBuddies Host',
    heading: 'Your sign-in link',
    textTitle: 'SweatBuddies Host Sign-In',
    button: 'Sign in to SweatBuddies',
    message:
      'Tap the button below to open your SweatBuddies passes, hosted events, and check-in roster. This link expires in 20 minutes.',
    textMessage:
      'Use this link to sign in to your SweatBuddies host workspace. It expires in 20 minutes.',
  }
}
