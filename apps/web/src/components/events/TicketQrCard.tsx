'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { QRCodeSVG } from 'qrcode.react'
import { CalendarPlus, CheckCircle2, Clock, Loader2 } from 'lucide-react'

interface TicketQrCardProps {
  slug: string
  ticketCode: string
  status: string
  attendeeName: string
  qrValue: string
  checkedInAt: string | null
}

export function TicketQrCard({
  slug,
  ticketCode,
  status,
  attendeeName,
  qrValue,
  checkedInAt,
}: TicketQrCardProps) {
  const router = useRouter()
  const [polls, setPolls] = useState(0)

  // If user just returned from Stripe/PayNow and webhook is still settling, poll gently
  useEffect(() => {
    if (status !== 'PENDING_PAYMENT' || polls >= 10) return
    const timer = window.setTimeout(() => {
      setPolls((n) => n + 1)
      router.refresh()
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [status, polls, router])

  const isConfirmed = status === 'CONFIRMED'
  const isPending = status === 'PENDING_PAYMENT'

  return (
    <div className="overflow-hidden rounded-3xl border border-black/15 bg-white shadow-[0_12px_40px_rgba(10,10,10,0.08)]">
      <div className="flex items-center justify-between border-b border-black/10 bg-[#0A0A0A] px-6 py-4 text-white">
        <div className="flex items-center gap-2 text-xs font-semibold">
          {isConfirmed ? (
            <>
              <CheckCircle2 className="h-4 w-4" />
              <span>{checkedInAt ? 'Checked in' : 'Spot confirmed'}</span>
            </>
          ) : isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Confirming payment...</span>
            </>
          ) : (
            <>
              <Clock className="h-4 w-4" />
              <span>{status === 'EXPIRED' ? 'Hold expired' : 'Cancelled'}</span>
            </>
          )}
        </div>
        <span className="font-mono text-xs font-bold tracking-wider">{ticketCode}</span>
      </div>

      <div className="flex flex-col items-center px-6 py-8 text-center">
        {isConfirmed ? (
          <>
            <div className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm">
              <QRCodeSVG
                value={qrValue}
                size={196}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#0A0A0A"
              />
            </div>
            <p className="mt-4 font-mono text-sm font-bold tracking-widest text-[#0A0A0A]">
              {ticketCode}
            </p>
            <p className="mt-1 text-sm text-[#525252]">
              Show this QR code to the host at check-in ({attendeeName})
            </p>
          </>
        ) : isPending ? (
          <div className="py-6">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#0A0A0A]" />
            <p className="mt-4 text-base font-semibold text-[#0A0A0A]">
              Waiting for payment confirmation
            </p>
            <p className="mt-1.5 max-w-xs text-sm text-[#525252]">
              PayNow and card confirmations usually finish within a few seconds. This page updates
              automatically.
            </p>
            <button
              type="button"
              onClick={() => router.refresh()}
              className="mt-5 rounded-full border border-black/15 px-4 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
            >
              Refresh status
            </button>
          </div>
        ) : (
          <div className="py-6">
            <p className="text-base font-semibold text-[#0A0A0A]">
              This ticket is no longer active
            </p>
            <p className="mt-1.5 max-w-xs text-sm text-[#525252]">
              The payment hold expired or was cancelled. Head back to the event page to reserve a
              new spot.
            </p>
          </div>
        )}

        {isConfirmed && (
          <div className="mt-6 w-full border-t border-black/10 pt-5">
            <a
              href={`/api/events/${encodeURIComponent(slug)}/ics`}
              download={`${slug}.ics`}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-85"
            >
              <CalendarPlus className="h-4 w-4" />
              Add to calendar (.ics)
            </a>
          </div>
        )}
      </div>
    </div>
  )
}
