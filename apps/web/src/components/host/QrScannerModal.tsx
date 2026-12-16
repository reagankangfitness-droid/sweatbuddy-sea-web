'use client'

import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import type { Html5Qrcode } from 'html5-qrcode'
import { CameraOff, CheckCircle2, CircleAlert, ScanLine, X } from 'lucide-react'
import { extractTicketCodeFromQrPayload } from '@/lib/host-ops'

type ScanResult = { ok: boolean; label: string }

interface QrScannerModalProps {
  open: boolean
  onClose: () => void
  onScanCode: (ticketCode: string) => Promise<ScanResult>
}

export function QrScannerModal({ open, onClose, onScanCode }: QrScannerModalProps) {
  const opener = useRef<HTMLElement | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)

  // Keep one request lock for both inputs, even if the dialog is reopened mid-save.
  async function checkIn(code: string) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    try {
      return await onScanCode(code)
    } catch {
      return {
        ok: false,
        label: 'Couldn’t check in this guest. Check your connection and try again.',
      }
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[79] bg-black/65 backdrop-blur-sm" />
        <Dialog.Content
          className="fixed inset-x-0 bottom-0 z-[80] mx-auto flex max-h-[95dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] bg-[#FAF9F6] px-5 text-[#10110F] shadow-2xl sm:bottom-auto sm:top-1/2 sm:max-h-[92dvh] sm:-translate-y-1/2 sm:rounded-[28px] sm:px-6"
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            opener.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null
            title.current?.focus()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            opener.current?.focus({ preventScroll: true })
          }}
        >
          <div className="flex items-center justify-between gap-2 pt-4">
            <Dialog.Title
              ref={title}
              tabIndex={-1}
              className="text-[26px] font-semibold leading-tight tracking-[-0.045em] outline-none"
            >
              Scan a ticket
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close scanner"
              className="-mr-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-black/5"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="-mx-1 min-h-0 overflow-y-auto overscroll-contain px-1 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <Dialog.Description className="mb-4 mt-1 text-sm leading-snug text-[#585953]">
              Scan the guest’s QR code or enter their ticket code to check them in.
            </Dialog.Description>
            <TicketScanner busy={busy} checkIn={checkIn} />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function TicketScanner({
  busy,
  checkIn,
}: {
  busy: boolean
  checkIn: (code: string) => Promise<ScanResult | undefined>
}) {
  const [manualCode, setManualCode] = useState('')
  const [result, setResult] = useState<ScanResult | null>(null)
  const [attempt, setAttempt] = useState(0)
  const previous = useRef<{ code: string; at: number } | null>(null)
  const inputId = useId()

  async function submit(payload: string, manual: boolean) {
    if (busy || (!manual && manualCode.trim())) return
    const code =
      extractTicketCodeFromQrPayload(payload) || (manual ? payload.trim().toUpperCase() : '')
    // A camera can decode the same pass many times while it stays in the frame.
    const last = previous.current
    const now = Date.now()
    previous.current = { code, at: now }
    if (!manual && last?.code === code && now - last.at < 2500) return
    if (!code) {
      if (!manual)
        setResult({
          ok: false,
          label: 'This QR code isn’t a ticket. Try the code on the guest’s pass.',
        })
      return
    }

    const response = await checkIn(code)
    if (!response) return
    previous.current = { code, at: Date.now() }
    setResult(response)
    if (manual && response.ok) setManualCode('')
  }

  return (
    <>
      <CameraPreview
        key={attempt}
        onDecode={(raw) => void submit(raw, false)}
        onRetry={() => setAttempt((value) => value + 1)}
      />
      <div role="status" aria-atomic="true">
        {busy ? (
          <p className="mt-3 text-sm font-medium">Checking ticket…</p>
        ) : (
          result && (
            <div
              className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-sm font-medium [overflow-wrap:anywhere] ${result.ok ? 'bg-emerald-100 text-emerald-950' : 'bg-amber-100 text-amber-950'}`}
            >
              {result.ok ? (
                <CheckCircle2 className="size-5 shrink-0" aria-hidden />
              ) : (
                <CircleAlert className="size-5 shrink-0" aria-hidden />
              )}
              {result.label}
            </div>
          )
        )}
      </div>
      <form
        className="mt-4"
        onSubmit={(event) => {
          event.preventDefault()
          void submit(manualCode, true)
        }}
      >
        <label htmlFor={inputId} className="text-[13px] font-semibold">
          Ticket code
        </label>
        <div className="mt-1.5 flex gap-2">
          <input
            id={inputId}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={manualCode}
            readOnly={busy}
            onChange={(event) => {
              setManualCode(event.target.value)
              setResult(null)
            }}
            placeholder="SB-…"
            className="h-12 min-w-0 flex-1 rounded-xl border border-black/15 bg-white px-3.5 text-base font-medium uppercase text-[#10110F] placeholder:text-[#777871] focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
          />
          <button
            type="submit"
            disabled={busy || !manualCode.trim()}
            className="min-h-12 shrink-0 rounded-full bg-[#10110F] px-5 text-[15px] font-semibold text-white hover:bg-[#30312F] disabled:opacity-50"
          >
            Check in
          </button>
        </div>
      </form>
    </>
  )
}

// Radix mounts portal content after the dialog opens. Keep the camera's lifetime
// tied to its own mounted region rather than the parent’s open state.
function CameraPreview({
  onDecode,
  onRetry,
}: {
  onDecode: (text: string) => void
  onRetry: () => void
}) {
  const regionId = useId().replace(/:/g, '')
  const [camera, setCamera] = useState<'starting' | 'ready' | 'failed'>('starting')
  const decode = useEffectEvent(onDecode)

  useEffect(() => {
    let closed = false
    let running: Html5Qrcode | undefined

    async function release(scanner: Html5Qrcode) {
      try {
        await scanner.stop()
      } catch {
        // A rejected start leaves no running camera to stop.
      }
      try {
        scanner.clear()
      } catch {
        // The portal may already have removed the camera region.
      }
    }

    async function start() {
      let scanner: Html5Qrcode | undefined
      try {
        const { Html5Qrcode } = await import('html5-qrcode')
        if (closed) return
        scanner = new Html5Qrcode(regionId)
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: (width, height) => {
              const edge = Math.floor(Math.min(width, height) * 0.76)
              return { width: edge, height: edge }
            },
          },
          (text) => {
            if (!closed) decode(text)
          },
          undefined,
        )
        // Permission can be granted after the user has dismissed the scanner.
        if (closed) return release(scanner)
        running = scanner
        setCamera('ready')
      } catch {
        if (scanner) await release(scanner)
        if (!closed) setCamera('failed')
      }
    }

    void start()
    return () => {
      closed = true
      if (running) void release(running)
    }
  }, [regionId])

  return (
    <div
      className={`relative grid min-h-36 content-center overflow-hidden rounded-2xl bg-[#10110F] text-white ${camera === 'ready' ? 'max-h-[min(42dvh,360px)]' : ''}`}
    >
      <div id={regionId} aria-hidden className="w-full" />
      {camera === 'starting' && (
        <div
          role="status"
          className="flex h-[min(36dvh,264px)] flex-col items-center justify-center gap-3 text-sm"
        >
          <ScanLine className="size-8 text-[#F4EB7A]" aria-hidden />
          Starting camera…
        </div>
      )}
      {camera === 'failed' && (
        <div className="flex flex-col items-center gap-2 px-4 py-5 text-center">
          <CameraOff className="size-6 text-[#F4EB7A]" aria-hidden />
          <p role="status" className="text-sm">
            Camera unavailable. Allow camera access or enter the ticket code below.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-11 rounded-full border border-white/25 px-5 text-sm font-semibold hover:bg-white/10"
          >
            Try again
          </button>
        </div>
      )}
    </div>
  )
}
