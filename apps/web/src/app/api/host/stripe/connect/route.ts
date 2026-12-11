import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { getAppBaseUrl } from '@/lib/hosted-events'
import { stripe } from '@/lib/stripe'

export const runtime = 'nodejs'

/**
 * Create (or reuse) a Stripe Connect Express account for the signed-in host
 * and return a fresh Stripe onboarding/dashboard URL.
 */
export async function POST(request: NextRequest) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json(
      { error: 'Stripe payouts are not configured on this environment yet.' },
      { status: 503 },
    )
  }

  try {
    const baseUrl = getAppBaseUrl(request.url)
    let accountId = host.stripeAccountId

    if (!accountId) {
      const account = await stripe.accounts.create({
        type: 'express',
        email: host.email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        business_profile: {
          name: host.clubName || host.name || undefined,
          product_description: 'Independent fitness sessions & community events on SweatBuddies',
        },
        metadata: {
          hostId: host.id,
        },
      })

      accountId = account.id
      await prisma.host.update({
        where: { id: host.id },
        data: {
          stripeAccountId: accountId,
          stripeChargesEnabled: Boolean(account.charges_enabled),
        },
      })
    }

    // If already enabled, offer a direct Express Dashboard login link; otherwise onboarding link
    const stripeAccount = await stripe.accounts.retrieve(accountId)
    const chargesEnabled = Boolean(stripeAccount.charges_enabled)

    if (chargesEnabled !== host.stripeChargesEnabled) {
      await prisma.host.update({
        where: { id: host.id },
        data: { stripeChargesEnabled: chargesEnabled },
      })
    }

    if (chargesEnabled) {
      const loginLink = await stripe.accounts.createLoginLink(accountId)
      return NextResponse.json({
        ok: true,
        connected: true,
        chargesEnabled: true,
        url: loginLink.url,
      })
    }

    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${baseUrl}/me?tab=profile&stripe=refresh`,
      return_url: `${baseUrl}/me?tab=profile&stripe=return`,
      type: 'account_onboarding',
    })

    return NextResponse.json({
      ok: true,
      connected: false,
      chargesEnabled: false,
      url: accountLink.url,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not connect Stripe payouts.'
    console.error('[stripe-connect] POST error:', message)
    return NextResponse.json(
      {
        error: message.includes('signed up for Connect')
          ? 'Stripe Connect is not enabled on the platform Stripe account yet.'
          : 'Could not start Stripe payout setup right now.',
      },
      { status: 502 },
    )
  }
}
