'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Inbox,
  LogOut,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import type { DirectoryCommunity } from '@/lib/directory'
import { CurationAssistant } from '@/components/admin/CurationAssistant'
import { SessionsPanel } from '@/components/admin/SessionsPanel'
import {
  TrustSafetyPanel,
  type AdminHostTrustItem,
  type AdminSafetyReportItem,
} from '@/components/admin/TrustSafetyPanel'
import {
  DAY_OPTIONS,
  DIRECTORY_CATEGORIES,
  getCategoryLabel,
  getRegionLabel,
  JOIN_PLATFORM_LABELS,
  SINGAPORE_REGIONS,
  TIME_OF_DAY_OPTIONS,
} from '@/lib/directory-constants'

interface AdminNomination {
  id: string
  communityName: string
  category: string
  sourceUrl: string
  note: string
  submitterName: string
  submitterEmail: string
  createdAt: string
}

interface AdminReport {
  id: string
  communitySlug: string
  communityName: string
  issueType: string
  details: string
  reporterEmail: string
  createdAt: string
}

interface CommunityFormState {
  id?: string
  name: string
  slug: string
  category: string
  region: string
  usualArea: string
  meetingPoint: string
  latitude: string
  longitude: string
  usualSchedule: string
  scheduleDays: string[]
  scheduleTimeOfDay: string[]
  paceOrLevel: string
  priceType: string
  priceDetails: string
  beginnerFriendly: boolean
  soloFriendly: boolean
  joinPlatform: string
  communityLink: string
  websiteUrl: string
  instagramHandle: string
  stravaUrl: string
  telegramUrl: string
  whatsappUrl: string
  sourceLabel: string
  sourceUrl: string
  coverImage: string
  description: string
  bestFor: string
  whatToExpect: string
  isActive: boolean
}

const EMPTY_FORM: CommunityFormState = {
  name: '',
  slug: '',
  category: 'running',
  region: 'central',
  usualArea: '',
  meetingPoint: '',
  latitude: '',
  longitude: '',
  usualSchedule: '',
  scheduleDays: [],
  scheduleTimeOfDay: [],
  paceOrLevel: '',
  priceType: 'free',
  priceDetails: '',
  beginnerFriendly: true,
  soloFriendly: true,
  joinPlatform: 'instagram',
  communityLink: '',
  websiteUrl: '',
  instagramHandle: '',
  stravaUrl: '',
  telegramUrl: '',
  whatsappUrl: '',
  sourceLabel: 'Official Instagram',
  sourceUrl: '',
  coverImage: '',
  description: '',
  bestFor: '',
  whatToExpect: '',
  isActive: true,
}

const SAMPLE_IMPORT_JSON = JSON.stringify(
  [
    {
      name: 'Example Marina Run Club',
      slug: 'example-marina-run-club',
      category: 'running',
      region: 'marina-bay',
      usualArea: 'Marina Bay',
      meetingPoint: 'Marina Barrage Green Roof',
      latitude: 1.2806,
      longitude: 103.871,
      usualSchedule: 'Wed 7:00 PM & Sat 7:00 AM',
      scheduleDays: ['wed', 'sat'],
      scheduleTimeOfDay: ['evening', 'weekend'],
      paceOrLevel: 'All paces (5:30–7:30/km)',
      priceType: 'free',
      priceDetails: 'Free weekly community runs',
      beginnerFriendly: true,
      soloFriendly: true,
      joinPlatform: 'instagram',
      communityLink: 'https://www.instagram.com/example/',
      description: 'Weekly social 5K and 8K loops around Marina Bay.',
      bestFor: 'First-timers looking for an easy-going evening run crew.',
      whatToExpect: 'Bag drop opens 15 minutes before start; pacer groups split at 7:05 PM.',
    },
  ],
  null,
  2,
)

function toFormState(item: DirectoryCommunity): CommunityFormState {
  return {
    id: item.id,
    name: item.name,
    slug: item.slug,
    category: item.category,
    region: item.region,
    usualArea: item.usualArea,
    meetingPoint: item.meetingPoint ?? '',
    latitude: String(item.latitude ?? ''),
    longitude: String(item.longitude ?? ''),
    usualSchedule: item.usualSchedule,
    scheduleDays: item.scheduleDays,
    scheduleTimeOfDay: item.scheduleTimeOfDay,
    paceOrLevel: item.paceOrLevel ?? '',
    priceType: item.priceType,
    priceDetails: item.priceDetails ?? '',
    beginnerFriendly: item.beginnerFriendly,
    soloFriendly: item.soloFriendly,
    joinPlatform: item.joinPlatform,
    communityLink: item.primaryJoinUrl,
    websiteUrl: item.websiteUrl ?? '',
    instagramHandle: item.instagramHandle ?? '',
    stravaUrl: item.stravaUrl ?? '',
    telegramUrl: item.telegramUrl ?? '',
    whatsappUrl: item.whatsappUrl ?? '',
    sourceLabel: item.sourceLabel,
    sourceUrl: item.sourceUrl ?? '',
    coverImage: item.coverImage ?? '',
    description: item.description,
    bestFor: item.bestFor ?? '',
    whatToExpect: item.whatToExpect ?? '',
    isActive: item.isActive,
  }
}

export function AdminWorkspace({
  initialCommunities,
  initialNominations,
  initialReports,
  initialSafetyReports = [],
  initialHosts = [],
}: {
  initialCommunities: DirectoryCommunity[]
  initialNominations: AdminNomination[]
  initialReports: AdminReport[]
  initialSafetyReports?: AdminSafetyReportItem[]
  initialHosts?: AdminHostTrustItem[]
}) {
  const router = useRouter()
  const [tab, setTab] = useState<'curation' | 'communities' | 'sessions' | 'import' | 'inbox' | 'safety'>(
    'curation',
  )
  const [communities, setCommunities] = useState(initialCommunities)
  const [nominations, setNominations] = useState(initialNominations)
  const [reports, setReports] = useState(initialReports)
  const [openSafetyCount, setOpenSafetyCount] = useState(initialSafetyReports.length)

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [editing, setEditing] = useState<CommunityFormState | null>(null)
  const [saving, setSaving] = useState(false)

  const [importMode, setImportMode] = useState<'json' | 'csv'>('json')
  const [importText, setImportText] = useState('')
  const [importing, setImporting] = useState(false)

  const inboxCount = nominations.length + reports.length

  const filteredCommunities = useMemo(() => {
    const q = search.trim().toLowerCase()
    return communities.filter((item) => {
      if (categoryFilter && item.category !== categoryFilter) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.usualArea.toLowerCase().includes(q)
      )
    })
  }, [communities, search, categoryFilter])

  async function refreshCommunities() {
    const response = await fetch('/api/admin/communities')
    if (response.ok) {
      const data = await response.json()
      setCommunities(data.communities ?? [])
    }
    router.refresh()
  }

  async function handleLogout() {
    await fetch('/api/admin/logout', { method: 'POST' })
    router.push('/admin/login')
    router.refresh()
  }

  async function handleSaveCommunity(event: React.FormEvent) {
    event.preventDefault()
    if (!editing) return
    setSaving(true)
    try {
      const isEdit = Boolean(editing.id)
      const url = isEdit ? `/api/admin/communities/${editing.id}` : '/api/admin/communities'
      const method = isEdit ? 'PATCH' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editing),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.error || 'Could not save community')
      }
      toast(isEdit ? 'Community updated' : 'Community created')
      setEditing(null)
      await refreshCommunities()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  async function handleVerifyToday(id: string) {
    const response = await fetch(`/api/admin/communities/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'verify_now' }),
    })
    if (response.ok) {
      toast('Marked verified today')
      await refreshCommunities()
    }
  }

  async function handleToggleActive(id: string) {
    const response = await fetch(`/api/admin/communities/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'toggle_active' }),
    })
    if (response.ok) {
      toast('Updated visibility')
      await refreshCommunities()
    }
  }

  async function handleDelete(item: DirectoryCommunity) {
    if (!window.confirm(`Delete "${item.name}"? This cannot be undone.`)) return
    const response = await fetch(`/api/admin/communities/${item.id}`, {
      method: 'DELETE',
    })
    if (response.ok) {
      toast(`Deleted ${item.name}`)
      await refreshCommunities()
    }
  }

  async function handleBulkImport() {
    if (!importText.trim()) return
    setImporting(true)
    try {
      let payload: Record<string, unknown>
      if (importMode === 'json') {
        const parsed = JSON.parse(importText)
        if (!Array.isArray(parsed)) {
          throw new Error('JSON must be an array of community objects.')
        }
        payload = { items: parsed }
      } else {
        payload = { csv: importText }
      }

      const response = await fetch('/api/admin/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.error || 'Import failed')
      }
      toast(`Imported ${data.imported} communities`)
      setImportText('')
      await refreshCommunities()
      setTab('communities')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Import failed')
    } finally {
      setImporting(false)
    }
  }

  async function handleInboxAction(
    kind: 'nomination' | 'report',
    id: string,
    action: 'approve' | 'reject' | 'resolve' | 'dismiss' | 'approve_claim' | 'verify_schedule',
  ) {
    const response = await fetch('/api/admin/inbox', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, id, action }),
    })
    if (!response.ok) {
      toast.error('Action failed')
      return
    }
    if (kind === 'nomination') {
      setNominations((prev) => prev.filter((item) => item.id !== id))
      if (action === 'approve') {
        toast('Approved & added to directory')
        await refreshCommunities()
      } else {
        toast('Nomination rejected')
      }
    } else {
      setReports((prev) => prev.filter((item) => item.id !== id))
      toast(
        action === 'approve_claim'
          ? 'Club ownership approved for the claimant email'
          : action === 'verify_schedule'
            ? 'Schedule verified'
            : action === 'dismiss'
              ? 'Report dismissed'
              : 'Report resolved',
      )
    }
  }

  function toggleArrayField(field: 'scheduleDays' | 'scheduleTimeOfDay', value: string) {
    if (!editing) return
    const current = editing[field]
    const next = current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value]
    setEditing({ ...editing, [field]: next })
  }

  return (
    <div className="min-h-screen bg-[#F6F6F5] text-[#0A0A0A]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-black/10 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2">
              <span className="text-[22px] font-bold tracking-[-.075em]">sweat<i className="font-normal">buddies</i></span>
              <span className="ml-1 border-l border-black/15 pl-3 text-xs font-semibold text-neutral-600">Admin</span>
            </Link>
            <span className="hidden rounded-full bg-[#F6F6F5] px-2.5 py-0.5 font-mono text-[11px] text-[#525252] sm:inline-flex">
              {communities.filter((c) => c.isActive).length} live / {communities.length} total
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="hidden items-center gap-1 rounded-full border border-black/15 px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A] sm:inline-flex"
            >
              View live site
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#525252] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <select
            aria-label="Admin section"
            value={tab}
            onChange={(event) => setTab(event.target.value as typeof tab)}
            className="max-w-full rounded-full border border-black/10 bg-white px-4 py-2 text-sm font-medium md:hidden"
          >
            <option value="curation">Curation</option>
            <option value="communities">Communities ({communities.length})</option>
            <option value="sessions">Live schedule</option>
            <option value="import">Bulk import</option>
            <option value="inbox">Inbox ({inboxCount})</option>
            <option value="safety">Trust &amp; Safety ({openSafetyCount})</option>
          </select>
          <div className="hidden max-w-full overflow-x-auto whitespace-nowrap rounded-full border border-black/10 bg-white p-1 md:inline-flex">
            <button
              type="button"
              onClick={() => setTab('curation')}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                tab === 'curation' ? 'bg-[#0A0A0A] text-white' : 'text-[#525252] hover:text-[#0A0A0A]'
              }`}
            >
              Curation
            </button>
            <button
              type="button"
              onClick={() => setTab('communities')}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                tab === 'communities'
                  ? 'bg-[#0A0A0A] text-white'
                  : 'text-[#525252] hover:text-[#0A0A0A]'
              }`}
            >
              Communities ({communities.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('sessions')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                tab === 'sessions'
                  ? 'bg-[#0A0A0A] text-white'
                  : 'text-[#525252] hover:text-[#0A0A0A]'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Live schedule
            </button>
            <button
              type="button"
              onClick={() => setTab('import')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                tab === 'import' ? 'bg-[#0A0A0A] text-white' : 'text-[#525252] hover:text-[#0A0A0A]'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              Bulk import
            </button>
            <button
              type="button"
              onClick={() => setTab('inbox')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                tab === 'inbox' ? 'bg-[#0A0A0A] text-white' : 'text-[#525252] hover:text-[#0A0A0A]'
              }`}
            >
              <Inbox className="h-3.5 w-3.5" />
              Inbox
              {inboxCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                    tab === 'inbox' ? 'bg-white text-[#0A0A0A]' : 'bg-[#0A0A0A] text-white'
                  }`}
                >
                  {inboxCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('safety')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                tab === 'safety'
                  ? 'bg-[#0A0A0A] text-[#F4EB7A]'
                  : 'text-[#525252] hover:text-[#0A0A0A]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Trust &amp; Safety
              {openSafetyCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                    tab === 'safety' ? 'bg-[#F4EB7A] text-[#0A0A0A]' : 'bg-red-600 text-white'
                  }`}
                >
                  {openSafetyCount}
                </span>
              )}
            </button>
          </div>

          {tab === 'communities' && (
            <button
              type="button"
              onClick={() => setEditing({ ...EMPTY_FORM })}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-85"
            >
              <Plus className="h-4 w-4" />
              Add community
            </button>
          )}
        </div>

        {tab === 'curation' && <CurationAssistant communities={communities} />}

        {tab === 'sessions' && (
          <SessionsPanel
            communities={communities.filter((c) => c.isActive && c.moderationStatus === 'LIVE')}
          />
        )}

        {/* Tab 1: Communities */}
        {tab === 'communities' && (
          <section className="mt-6 rounded-2xl border border-black/10 bg-white">
            <div className="flex flex-col gap-3 border-b border-black/10 p-4 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737373]" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Filter by name, slug, or area..."
                  className="h-10 w-full rounded-xl border border-black/15 bg-[#F6F6F5] pl-9 pr-3 text-sm focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                className="h-10 rounded-xl border border-black/15 bg-white px-3 text-sm focus:border-[#0A0A0A] focus:outline-none"
              >
                <option value="">All categories</option>
                {DIRECTORY_CATEGORIES.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-black/10 bg-[#F6F6F5] font-mono text-[11px] uppercase tracking-wider text-[#737373]">
                  <tr>
                    <th className="px-4 py-3">Community</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Area & Schedule</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  {filteredCommunities.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F6F6F5]/60">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#0A0A0A]">{item.name}</p>
                        <p className="font-mono text-[11px] text-[#737373]">/{item.slug}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="rounded-full bg-[#F6F6F5] px-2.5 py-1 text-xs font-medium text-[#0A0A0A]">
                          {getCategoryLabel(item.category)}
                        </span>
                      </td>
                      <td className="max-w-xs px-4 py-3.5 text-xs text-[#525252]">
                        <p className="truncate font-medium text-[#0A0A0A]">
                          {item.meetingPoint || item.usualArea}
                        </p>
                        <p className="mt-0.5 truncate">{item.usualSchedule}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                            item.isActive
                              ? 'bg-[#0A0A0A] text-white'
                              : 'border border-black/15 bg-white text-[#737373]'
                          }`}
                        >
                          {item.isActive ? 'LIVE' : 'HIDDEN'}
                        </span>
                        <p className="mt-1 font-mono text-[10px] text-[#737373]">
                          {item.lastVerifiedAt
                            ? new Date(item.lastVerifiedAt).toLocaleDateString('en-SG', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })
                            : 'Unverified'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleVerifyToday(item.id)}
                            title="Mark verified today"
                            className="rounded-lg p-2 text-[#525252] hover:bg-black/5 hover:text-[#0A0A0A]"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(item.id)}
                            title={item.isActive ? 'Hide listing' : 'Publish listing'}
                            className="rounded-lg p-2 text-[#525252] hover:bg-black/5 hover:text-[#0A0A0A]"
                          >
                            {item.isActive ? (
                              <Eye className="h-4 w-4" />
                            ) : (
                              <EyeOff className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditing(toFormState(item))}
                            title="Edit community"
                            className="rounded-lg p-2 text-[#525252] hover:bg-black/5 hover:text-[#0A0A0A]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            title="Delete community"
                            className="rounded-lg p-2 text-[#737373] hover:bg-black/5 hover:text-[#0A0A0A]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredCommunities.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-sm text-[#737373]">
                        No communities match your filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab 2: Bulk Import */}
        {tab === 'import' && (
          <section className="mt-6 rounded-2xl border border-black/10 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">Bulk JSON / CSV import</h2>
                <p className="mt-1 text-xs text-[#525252]">
                  Rows are upserted by <code className="font-mono">slug</code> (or generated from{' '}
                  <code className="font-mono">name</code>). Existing listings with matching slugs
                  are safely updated.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImportMode('json')}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                    importMode === 'json'
                      ? 'bg-[#0A0A0A] text-white'
                      : 'bg-[#F6F6F5] text-[#525252]'
                  }`}
                >
                  JSON
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('csv')}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                    importMode === 'csv' ? 'bg-[#0A0A0A] text-white' : 'bg-[#F6F6F5] text-[#525252]'
                  }`}
                >
                  CSV
                </button>
                {importMode === 'json' && (
                  <button
                    type="button"
                    onClick={() => setImportText(SAMPLE_IMPORT_JSON)}
                    className="rounded-full border border-black/15 px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
                  >
                    Load sample
                  </button>
                )}
              </div>
            </div>

            <textarea
              rows={14}
              value={importText}
              onChange={(event) => setImportText(event.target.value)}
              placeholder={
                importMode === 'json'
                  ? 'Paste a JSON array of community objects...'
                  : 'name,slug,category,region,usualArea,meetingPoint,usualSchedule,priceType,joinPlatform,communityLink'
              }
              className="mt-4 w-full rounded-xl border border-black/15 bg-[#F6F6F5] p-4 font-mono text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:bg-white focus:outline-none"
            />

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={importing || !importText.trim()}
                onClick={handleBulkImport}
                className="inline-flex items-center gap-2 rounded-full bg-[#0A0A0A] px-6 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-85 disabled:opacity-40"
              >
                <Upload className="h-4 w-4" />
                {importing ? 'Importing...' : 'Import & upsert'}
              </button>
            </div>
          </section>
        )}

        {/* Tab 3: Inbox */}
        {tab === 'safety' && (
          <TrustSafetyPanel
            initialReports={initialSafetyReports}
            initialHosts={initialHosts}
            onOpenReportCountChange={setOpenSafetyCount}
          />
        )}

        {tab === 'inbox' && (
          <section className="mt-6 grid gap-6 lg:grid-cols-2">
            {/* Nominations */}
            <div className="rounded-2xl border border-black/10 bg-white p-6">
              <h2 className="text-base font-semibold tracking-tight">
                Pending nominations ({nominations.length})
              </h2>
              <div className="mt-4 space-y-3">
                {nominations.map((item) => (
                  <div key={item.id} className="rounded-xl border border-black/10 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[#0A0A0A]">{item.communityName}</p>
                        <p className="mt-0.5 text-xs text-[#525252]">
                          {getCategoryLabel(item.category)}
                        </p>
                      </div>
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A0A0A] underline"
                      >
                        Source
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    </div>
                    {item.note && (
                      <p className="mt-2 whitespace-pre-line text-xs text-[#525252]">{item.note}</p>
                    )}
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleInboxAction('nomination', item.id, 'approve')}
                        className="inline-flex items-center gap-1 rounded-full bg-[#0A0A0A] px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve & publish
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInboxAction('nomination', item.id, 'reject')}
                        className="rounded-full border border-black/15 px-3.5 py-1.5 text-xs font-semibold text-[#525252] hover:text-[#0A0A0A]"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
                {nominations.length === 0 && (
                  <p className="py-8 text-center text-xs text-[#737373]">No pending nominations.</p>
                )}
              </div>
            </div>

            {/* Outdated & Update Reports */}
            <div className="rounded-2xl border border-black/10 bg-white p-6">
              <h2 className="text-base font-semibold tracking-tight">
                Outdated & update reports ({reports.length})
              </h2>
              <div className="mt-4 space-y-3">
                {reports.map((item) => (
                  <div key={item.id} className="rounded-xl border border-black/10 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#0A0A0A]">{item.communityName}</p>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#737373]">
                          {item.issueType.replace(/_/g, ' ')}
                        </p>
                      </div>
                      <Link
                        href={`/communities/${item.communitySlug}`}
                        target="_blank"
                        className="text-xs font-semibold text-[#0A0A0A] underline"
                      >
                        View
                      </Link>
                    </div>
                    {item.details && (
                      <p className="mt-2 whitespace-pre-line text-xs text-[#525252]">
                        {item.details}
                      </p>
                    )}
                    {item.issueType === 'claim_club' && (
                      <p className="mt-2 text-xs text-[#525252]">
                        Claimant: {item.reporterEmail || 'No email provided'}. Approve only after
                        checking that this email controls the club.
                      </p>
                    )}
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleInboxAction(
                            'report',
                            item.id,
                            item.issueType === 'claim_club'
                              ? 'approve_claim'
                              : ['schedule_confirmation', 'schedule_confirmed'].includes(
                                    item.issueType,
                                  )
                                ? 'verify_schedule'
                                : 'resolve',
                          )
                        }
                        className="rounded-full bg-[#0A0A0A] px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        {item.issueType === 'claim_club'
                          ? 'Approve ownership'
                          : ['schedule_confirmation', 'schedule_confirmed'].includes(item.issueType)
                            ? 'Verify schedule'
                            : 'Mark resolved'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInboxAction('report', item.id, 'dismiss')}
                        className="rounded-full border border-black/15 px-3.5 py-1.5 text-xs font-semibold text-[#525252] hover:text-[#0A0A0A]"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
                {reports.length === 0 && (
                  <p className="py-8 text-center text-xs text-[#737373]">No open reports.</p>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Create / Edit Community Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleSaveCommunity}
            className="my-8 w-full max-w-2xl rounded-2xl border border-black/15 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-black/10 pb-4">
              <h2 className="text-lg font-semibold tracking-tight">
                {editing.id ? `Edit ${editing.name}` : 'Add Singapore community'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#737373] hover:bg-[#F6F6F5] hover:text-[#0A0A0A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Community name *">
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Slug (optional — auto from name)">
                <input
                  value={editing.slug}
                  onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                  disabled={Boolean(editing.id)}
                  className={`${INPUT_CLS} disabled:bg-[#F6F6F5]`}
                />
              </Field>
              <Field label="Category">
                <select
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                  className={INPUT_CLS}
                >
                  {DIRECTORY_CATEGORIES.map((item) => (
                    <option key={item.slug} value={item.slug}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Singapore region">
                <select
                  value={editing.region}
                  onChange={(e) => setEditing({ ...editing, region: e.target.value })}
                  className={INPUT_CLS}
                >
                  {SINGAPORE_REGIONS.map((item) => (
                    <option key={item.slug} value={item.slug}>
                      {getRegionLabel(item.slug)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Usual area">
                <input
                  value={editing.usualArea}
                  onChange={(e) => setEditing({ ...editing, usualArea: e.target.value })}
                  placeholder="e.g., Marina Bay / CBD"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Exact meeting point">
                <input
                  value={editing.meetingPoint}
                  onChange={(e) => setEditing({ ...editing, meetingPoint: e.target.value })}
                  placeholder="e.g., Marina Barrage Green Roof"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Latitude">
                <input
                  value={editing.latitude}
                  onChange={(e) => setEditing({ ...editing, latitude: e.target.value })}
                  placeholder="1.2806"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Longitude">
                <input
                  value={editing.longitude}
                  onChange={(e) => setEditing({ ...editing, longitude: e.target.value })}
                  placeholder="103.8710"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Usual schedule" full>
                <input
                  value={editing.usualSchedule}
                  onChange={(e) => setEditing({ ...editing, usualSchedule: e.target.value })}
                  placeholder="e.g., Wed 7:00 PM & Sat 7:00 AM"
                  className={INPUT_CLS}
                />
              </Field>

              {/* Days & Time of day toggles */}
              <div className="sm:col-span-2">
                <p className="text-xs font-semibold text-[#0A0A0A]">Days & Time of day</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {DAY_OPTIONS.map((day) => (
                    <button
                      key={day.slug}
                      type="button"
                      onClick={() => toggleArrayField('scheduleDays', day.slug)}
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        editing.scheduleDays.includes(day.slug)
                          ? 'bg-[#0A0A0A] text-white'
                          : 'bg-[#F6F6F5] text-[#525252]'
                      }`}
                    >
                      {day.label}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {TIME_OF_DAY_OPTIONS.map((slot) => (
                    <button
                      key={slot.slug}
                      type="button"
                      onClick={() => toggleArrayField('scheduleTimeOfDay', slot.slug)}
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        editing.scheduleTimeOfDay.includes(slot.slug)
                          ? 'bg-[#0A0A0A] text-white'
                          : 'bg-[#F6F6F5] text-[#525252]'
                      }`}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              </div>

              <Field label="Pace / level">
                <input
                  value={editing.paceOrLevel}
                  onChange={(e) => setEditing({ ...editing, paceOrLevel: e.target.value })}
                  placeholder="e.g., All paces (5:00–7:30/km)"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Price type">
                <select
                  value={editing.priceType}
                  onChange={(e) => setEditing({ ...editing, priceType: e.target.value })}
                  className={INPUT_CLS}
                >
                  <option value="free">Free</option>
                  <option value="free_paid">Free & paid options</option>
                  <option value="paid">Paid</option>
                </select>
              </Field>
              <Field label="Price details" full>
                <input
                  value={editing.priceDetails}
                  onChange={(e) => setEditing({ ...editing, priceDetails: e.target.value })}
                  placeholder="e.g., Free weekly runs; optional S$30 club singlet"
                  className={INPUT_CLS}
                />
              </Field>

              <Field label="Primary join platform">
                <select
                  value={editing.joinPlatform}
                  onChange={(e) => setEditing({ ...editing, joinPlatform: e.target.value })}
                  className={INPUT_CLS}
                >
                  {Object.entries(JOIN_PLATFORM_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Primary join URL">
                <input
                  value={editing.communityLink}
                  onChange={(e) => setEditing({ ...editing, communityLink: e.target.value })}
                  placeholder="https://..."
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Website URL">
                <input
                  value={editing.websiteUrl}
                  onChange={(e) => setEditing({ ...editing, websiteUrl: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Instagram handle">
                <input
                  value={editing.instagramHandle}
                  onChange={(e) => setEditing({ ...editing, instagramHandle: e.target.value })}
                  placeholder="runningdepartment"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Strava URL">
                <input
                  value={editing.stravaUrl}
                  onChange={(e) => setEditing({ ...editing, stravaUrl: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Telegram / WhatsApp URL">
                <input
                  value={editing.telegramUrl}
                  onChange={(e) => setEditing({ ...editing, telegramUrl: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Cover image path or URL" full>
                <input
                  value={editing.coverImage}
                  onChange={(e) => setEditing({ ...editing, coverImage: e.target.value })}
                  placeholder="/banner/run-club.jpg"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Description" full>
                <textarea
                  rows={3}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-black/15 p-3 text-sm focus:border-[#0A0A0A] focus:outline-none"
                />
              </Field>
              <Field label="Best for" full>
                <textarea
                  rows={2}
                  value={editing.bestFor}
                  onChange={(e) => setEditing({ ...editing, bestFor: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-black/15 p-3 text-sm focus:border-[#0A0A0A] focus:outline-none"
                />
              </Field>
              <Field label="What to expect" full>
                <textarea
                  rows={2}
                  value={editing.whatToExpect}
                  onChange={(e) => setEditing({ ...editing, whatToExpect: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-black/15 p-3 text-sm focus:border-[#0A0A0A] focus:outline-none"
                />
              </Field>

              <div className="flex flex-wrap items-center gap-5 sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={editing.beginnerFriendly}
                    onChange={(e) => setEditing({ ...editing, beginnerFriendly: e.target.checked })}
                  />
                  First-timer friendly
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={editing.soloFriendly}
                    onChange={(e) => setEditing({ ...editing, soloFriendly: e.target.checked })}
                  />
                  Solo-friendly
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={editing.isActive}
                    onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                  />
                  Published (LIVE)
                </label>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-black/10 pt-4">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-full border border-black/15 px-4 py-2 text-xs font-semibold text-[#525252]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-[#0A0A0A] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save community'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

const INPUT_CLS =
  'mt-1.5 h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none'

function Field({
  label,
  full = false,
  children,
}: {
  label: string
  full?: boolean
  children: React.ReactNode
}) {
  return (
    <label className={`block text-xs font-semibold text-[#0A0A0A] ${full ? 'sm:col-span-2' : ''}`}>
      {label}
      {children}
    </label>
  )
}
