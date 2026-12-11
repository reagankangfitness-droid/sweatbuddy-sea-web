import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentHost } from '@/lib/host-auth'
import { stripe } from '@/lib/stripe'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const host = await getCurrentHost(request)
  if (!host) {
    return NextResponse.json({ error: 'Host sign-in required.' }, { status: 401 })
  }

  if (!host.stripeAccountId) {
    return NextResponse.json({
      ok: true,
      hasAccount: false,
      chargesEnabled: false,
      payoutsEnabled: false,
      detailsSubmitted: false,
    })
  }

  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json({
      ok: true,
      hasAccount: true,
      chargesEnabled: host.stripeChargesEnabled,
      payoutsEnabled: false,
      detailsSubmitted: host.stripeChargesEnabled,
    })
  }

  try {
    const account = await stripe.accounts.retrieve(host.stripeAccountId)
    const chargesEnabled = Boolean(account.charges_enabled)

    if (chargesEnabled !== host.stripeChargesEnabled) {
      await prisma.host.update({
        where: { id: host.id },
        data: { stripeChargesEnabled: chargesEnabled },
      })
    }

    return NextResponse.json({
      ok: true,
      hasAccount: true,
      chargesEnabled,
      payoutsEnabled: Boolean(account.payouts_enabled),
      detailsSubmitted: Boolean(account.details_submitted),
    })
  } catch (err) {
    console.error('[stripe-status] GET error:', err)
    return NextResponse.json({
      ok: true,
      hasAccount: true,
      chargesEnabled: host.stripeChargesEnabled,
      payoutsEnabled: false,
      detailsSubmitted: host.stripeChargesEnabled,
    })
  }
}
