'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Camera, CheckCircle2, Keyboard, X } from 'lucide-react'
import { extractTicketCodeFromQrPayload } from '@/lib/host-ops'

interface QrScannerModalProps {
  open: boolean
  onClose: () => void
  onScanCode: (ticketCode: string) => Promise<{ ok: boolean; label: string }>
}

export function QrScannerModal({ open, onClose, onScanCode }: QrScannerModalProps) {
  const regionId = useId().replace(/:/g, '')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [cameraReady, setCameraReady] = useState(false)
  const [manualCode, setManualCode] = useState('')
  const [manualBusy, setManualBusy] = useState(false)
  const [lastResult, setLastResult] = useState<{ ok: boolean; label: string } | null>(null)

  const onScanRef = useRef(onScanCode)
  useEffect(() => {
    onScanRef.current = onScanCode
  }, [onScanCode])
  const recentScanRef = useRef<{ code: string; at: number } | null>(null)
  const processingRef = useRef(false)

  useEffect(() => {
    if (!open) return

    let cancelled = false
    let scannerInstance: { stop: () => Promise<void>; clear: () => void } | null = null

    async function startScanner() {
      setCameraError(null)
      setCameraReady(false)
      try {
        const mod = await import('html5-qrcode')
        if (cancelled) return

        const qr = new mod.Html5Qrcode(regionId)
        scannerInstance = qr

        await qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            const code = extractTicketCodeFromQrPayload(decodedText)
            if (!code || processingRef.current) return
            const now = Date.now()
            if (
              recentScanRef.current &&
              recentScanRef.current.code === code &&
              now - recentScanRef.current.at < 2500
            ) {
              return
            }
            recentScanRef.current = { code, at: now }
            processingRef.current = true
            void onScanRef
              .current(code)
              .then((res) => {
                if (!cancelled) setLastResult(res)
              })
              .finally(() => {
                processingRef.current = false
              })
          },
          () => {
            // Ignore per-frame decode misses
          },
        )

        if (!cancelled) {
          setCameraReady(true)
        }
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error ? err.message : 'Camera permission unavailable on this device.'
          setCameraError(msg)
        }
      }
    }

    void startScanner()

    return () => {
      cancelled = true
      if (scannerInstance) {
        void scannerInstance
          .stop()
          .catch(() => undefined)
          .finally(() => {
            try {
              scannerInstance?.clear()
            } catch {
              // Ignore DOM teardown race
            }
          })
      }
    }
  }, [open, regionId])

  if (!open) return null

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault()
    const code = extractTicketCodeFromQrPayload(manualCode) || manualCode.trim().toUpperCase()
    if (!code) return
    setManualBusy(true)
    try {
      const res = await onScanCode(code)
      setLastResult(res)
      if (res.ok) setManualCode('')
    } finally {
      setManualBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Scan guest QR pass"
    >
      <div className="w-full max-w-md overflow-hidden rounded-t-2xl border border-[#E8E5DF] bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#ECE9E2] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-[#0A0A0A]" />
            <h2 className="text-sm font-semibold text-[#0A0A0A]">Scan guest QR pass</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B665E] hover:bg-[#FAF9F6] hover:text-[#0A0A0A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          <div className="relative overflow-hidden rounded-xl bg-[#0A0A0A]">
            <div id={regionId} className="min-h-[260px] w-full" />
            {!cameraReady && !cameraError && (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-white/75">
                Starting rear camera…
              </div>
            )}
            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center text-xs text-white/80">
                <p className="font-medium text-white">Camera unavailable</p>
                <p className="mt-1 text-white/65">{cameraError}</p>
              </div>
            )}
          </div>

          {lastResult && (
            <div
              className={`mt-3 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                lastResult.ok
                  ? 'bg-emerald-50 text-emerald-900'
                  : 'bg-amber-50 text-amber-900'
              }`}
            >
              {lastResult.ok && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
              <span>{lastResult.label}</span>
            </div>
          )}

          {/* Manual fallback */}
          <form onSubmit={handleManualSubmit} className="mt-4 flex items-center gap-2">
            <div className="relative flex-1">
              <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78736A]" />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Or enter ticket code (SB-…)"
                className="h-9 w-full rounded-lg border border-[#E2DFD9] bg-[#FAF9F6] pl-8 pr-3 font-mono text-xs uppercase text-[#0A0A0A] placeholder:normal-case placeholder:font-sans placeholder:text-[#A8A29E] focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={manualBusy || !manualCode.trim()}
              className="h-9 shrink-0 rounded-lg bg-[#0A0A0A] px-3 text-xs font-medium text-white hover:bg-[#262626] disabled:opacity-50"
            >
              Check in
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
