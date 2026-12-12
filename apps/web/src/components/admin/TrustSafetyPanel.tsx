'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  AtSign,
  BadgeCheck,
  Check,
  ExternalLink,
  Flag,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { getSafetyReasonLabel } from '@/lib/host-trust-shared'

export interface AdminSafetyReportItem {
  id: string
  targetLabel: string
  reason: string
  details: string
  reporterEmail: string
  status: string
  eventSlug: string | null
  hostHandle: string | null
  hostName: string | null
  createdAt: string
}

export interface AdminHostTrustItem {
  id: string
  email: string
  displayName: string
  handle: string | null
  instagram: string | null
  stravaUrl: string | null
  isVerified: boolean
  stripeChargesEnabled: boolean
  sessionsHosted: number
  totalCheckedIn: number
  feedbackCount: number
  wouldJoinAgainPct: number | null
  openReports: number
  createdAt: string
}

interface TrustSafetyPanelProps {
  initialReports: AdminSafetyReportItem[]
  initialHosts: AdminHostTrustItem[]
  onOpenReportCountChange?: (nextCount: number) => void
}

export function TrustSafetyPanel({
  initialReports,
  initialHosts,
  onOpenReportCountChange,
}: TrustSafetyPanelProps) {
  const [reports, setReports] = useState<AdminSafetyReportItem[]>(initialReports)
  const [hosts, setHosts] = useState<AdminHostTrustItem[]>(initialHosts)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [hostSearch, setHostSearch] = useState('')

  async function handleReportAction(id: string, status: 'RESOLVED' | 'DISMISSED') {
    setBusyId(id)
    try {
      const response = await fetch('/api/admin/safety', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'report', id, status }),
      })
      if (!response.ok) {
        toast.error('Could not update safety report.')
        return
      }
      setReports((prev) => {
        const next = prev.filter((item) => item.id !== id)
        onOpenReportCountChange?.(next.length)
        return next
      })
      toast.success(status === 'RESOLVED' ? 'Safety report resolved' : 'Safety report dismissed')
    } catch {
      toast.error('Network error updating report.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleToggleVerifyHost(host: AdminHostTrustItem) {
    setBusyId(host.id)
    const nextVerified = !host.isVerified
    try {
      const response = await fetch('/api/admin/safety', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'verify_host',
          hostId: host.id,
          isVerified: nextVerified,
        }),
      })
      if (!response.ok) {
        toast.error('Could not update host verification.')
        return
      }
      setHosts((prev) =>
        prev.map((h) => (h.id === host.id ? { ...h, isVerified: nextVerified } : h)),
      )
      toast.success(
        nextVerified
          ? `${host.displayName} is now a Verified Host`
          : `Manual verification removed for ${host.displayName}`,
      )
    } catch {
      toast.error('Network error updating host.')
    } finally {
      setBusyId(null)
    }
  }

  const filteredHosts = hosts.filter((h) => {
    const q = hostSearch.trim().toLowerCase()
    if (!q) return true
    return (
      h.displayName.toLowerCase().includes(q) ||
      h.email.toLowerCase().includes(q) ||
      (h.handle ?? '').toLowerCase().includes(q) ||
      (h.instagram ?? '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="mt-6 space-y-8">
      {/* Section 1: Open Safety Reports */}
      <section className="overflow-hidden rounded-2xl border border-black/10 bg-white">
        <div className="flex items-center justify-between border-b border-black/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#0A0A0A]" />
            <h2 className="text-sm font-semibold text-[#0A0A0A]">
              Open safety reports ({reports.length})
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#737373]">Private triage queue</span>
        </div>

        {reports.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-[#0A0A0A]">No open safety reports</p>
            <p className="mt-1 text-xs text-[#737373]">
              Reports from event pages, host profiles, and post-session checks appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-black/10">
            {reports.map((report) => (
              <div
                key={report.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-800">
                      <Flag className="h-3 w-3" />
                      {getSafetyReasonLabel(report.reason)}
                    </span>
                    <span className="text-sm font-semibold text-[#0A0A0A]">
                      {report.targetLabel}
                    </span>
                    {report.eventSlug && (
                      <Link
                        href={`/e/${report.eventSlug}`}
                        target="_blank"
                        className="inline-flex items-center gap-0.5 text-xs text-[#525252] underline underline-offset-2 hover:text-[#0A0A0A]"
                      >
                        Event
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    )}
                    {report.hostHandle && (
                      <Link
                        href={`/h/${report.hostHandle}`}
                        target="_blank"
                        className="inline-flex items-center gap-0.5 text-xs text-[#525252] underline underline-offset-2 hover:text-[#0A0A0A]"
                      >
                        /h/{report.hostHandle}
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                  {report.details && (
                    <p className="text-xs leading-relaxed text-[#404040]">{report.details}</p>
                  )}
                  <p className="font-mono text-[11px] text-[#737373]">
                    {report.hostName ? `Host: ${report.hostName} · ` : ''}
                    {report.reporterEmail ? `From: ${report.reporterEmail} · ` : 'Anonymous · '}
                    {new Date(report.createdAt).toLocaleString('en-SG', {
                      day: 'numeric',
                      month: 'short',
                      hour: 'numeric',
                      minute: '2-digit',
                      timeZone: 'Asia/Singapore',
                    })}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === report.id}
                    onClick={() => handleReportAction(report.id, 'RESOLVED')}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0A0A0A] px-3.5 text-xs font-semibold text-[#F4EB7A] hover:bg-[#262626] disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Resolve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === report.id}
                    onClick={() => handleReportAction(report.id, 'DISMISSED')}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-black/15 px-3 text-xs font-semibold text-[#525252] hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Host Verification Directory */}
      <section className="overflow-hidden rounded-2xl border border-black/10 bg-white">
        <div className="flex flex-col gap-3 border-b border-black/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#0A0A0A]" />
            <h2 className="text-sm font-semibold text-[#0A0A0A]">
              Host verification &amp; trust ({hosts.length})
            </h2>
          </div>
          <input
            type="search"
            value={hostSearch}
            onChange={(e) => setHostSearch(e.target.value)}
            placeholder="Filter hosts by name, email, handle, IG..."
            className="h-9 w-full rounded-full border border-black/15 bg-[#FAF9F6] px-3.5 text-xs text-[#0A0A0A] placeholder:text-[#737373] focus:border-[#0A0A0A] focus:outline-none sm:w-72"
          />
        </div>

        {filteredHosts.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-[#737373]">
            No hosts match that filter.
          </div>
        ) : (
          <div className="divide-y divide-black/10">
            {filteredHosts.map((host) => {
              const autoVerifiedByStripe = !host.isVerified && host.stripeChargesEnabled && host.openReports === 0
              return (
                <div
                  key={host.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#0A0A0A]">
                        {host.displayName}
                      </span>
                      {(host.isVerified || autoVerifiedByStripe) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#0A0A0A] px-2 py-0.5 text-[10px] font-semibold text-[#F4EB7A]">
                          <BadgeCheck className="h-3 w-3" />
                          {host.isVerified ? 'Verified (Admin)' : 'Verified (Stripe KYC)'}
                        </span>
                      )}
                      {host.openReports > 0 && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-800">
                          {host.openReports} open {host.openReports === 1 ? 'flag' : 'flags'}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#525252]">
                      <span className="font-mono text-[11px]">{host.email}</span>
                      {host.handle && (
                        <Link
                          href={`/h/${host.handle}`}
                          target="_blank"
                          className="font-mono text-[11px] underline underline-offset-2 hover:text-[#0A0A0A]"
                        >
                          /h/{host.handle}
                        </Link>
                      )}
                      {host.instagram && (
                        <a
                          href={`https://instagram.com/${encodeURIComponent(host.instagram)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#0A0A0A] hover:underline"
                        >
                          <AtSign className="h-3 w-3" />
                          {host.instagram}
                        </a>
                      )}
                      {host.stravaUrl && (
                        <a
                          href={host.stravaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#FC4C02] hover:underline"
                        >
                          <Activity className="h-3 w-3" />
                          Strava
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-[#737373]">
                      <span>{host.sessionsHosted} sessions</span>
                      <span>·</span>
                      <span>{host.totalCheckedIn} checked in</span>
                      {host.wouldJoinAgainPct !== null && (
                        <>
                          <span>·</span>
                          <span className="text-emerald-700">
                            {host.wouldJoinAgainPct}% would join again ({host.feedbackCount})
                          </span>
                        </>
                      )}
                      {host.stripeChargesEnabled && (
                        <>
                          <span>·</span>
                          <span>Stripe KYC ✓</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === host.id}
                      onClick={() => handleToggleVerifyHost(host)}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                        host.isVerified
                          ? 'border border-black/15 bg-white text-[#525252] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                          : 'bg-[#0A0A0A] text-[#F4EB7A] hover:bg-[#262626]'
                      }`}
                    >
                      <BadgeCheck className="h-3.5 w-3.5" />
                      {host.isVerified ? 'Revoke badge' : 'Verify host'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
