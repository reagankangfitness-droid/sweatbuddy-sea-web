'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react'
import { DIRECTORY_CATEGORIES } from '@/lib/directory-constants'
import { DEFAULT_WAIVER_TEXT } from '@/lib/hosted-events'

interface CommunityOption {
  slug: string
  name: string
}

interface CreateHostedEventFormProps {
  communities: CommunityOption[]
  defaultDate: string
}

export function CreateHostedEventForm({
  communities,
  defaultDate,
}: CreateHostedEventFormProps) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('running')
  const [date, setDate] = useState(defaultDate)
  const [startTime, setStartTime] = useState('07:30')
  const [endTime, setEndTime] = useState('09:00')
  const [locationName, setLocationName] = useState('')
  const [locationUrl, setLocationUrl] = useState('')
  const [capacity, setCapacity] = useState('25')
  const [priceDollars, setPriceDollars] = useState('0')
  const [description, setDescription] = useState('')
  const [communitySlug, setCommunitySlug] = useState('')
  const [waiverText, setWaiverText] = useState(DEFAULT_WAIVER_TEXT)
  const [showWaiverEditor, setShowWaiverEditor] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const parsedPrice = Number(priceDollars)
  const isPaid = Number.isFinite(parsedPrice) && parsedPrice > 0

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    if (!title.trim() || !locationName.trim() || !date || !startTime) {
      setError('Please fill in title, date, start time, and meeting spot.')
      return
    }

    const numericCapacity = capacity.trim() === '' ? null : Number(capacity)
    if (
      numericCapacity !== null &&
      (!Number.isInteger(numericCapacity) || numericCapacity < 1)
    ) {
      setError('Capacity must be a positive whole number, or leave blank for unlimited.')
      return
    }

    const numericPrice = priceDollars.trim() === '' ? 0 : Number(priceDollars)
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      setError('Price must be 0 (Free) or a valid SGD amount.')
      return
    }

    setSubmitting(true)
    try {
      const response = await fetch('/api/host/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          category,
          communitySlug: communitySlug || undefined,
          date,
          startTime,
          endTime: endTime.trim() || undefined,
          locationName: locationName.trim(),
          locationUrl: locationUrl.trim() || undefined,
          capacity: numericCapacity,
          priceDollars: numericPrice,
          waiverText: waiverText.trim() || DEFAULT_WAIVER_TEXT,
        }),
      })

      const data = (await response.json()) as {
        ok?: boolean
        error?: string
        rosterUrl?: string
      }

      if (!response.ok || !data.rosterUrl) {
        setError(data.error || 'Could not publish event. Please check the fields and try again.')
        return
      }

      router.push(`${data.rosterUrl}?created=1`)
    } catch {
      setError('Network error while creating event. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="zine-box-lg p-6 sm:p-8" noValidate>
      {error && (
        <div
          role="alert"
          className="mb-6 rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-[#EBEAE4] px-4 py-3 font-mono text-xs font-bold text-[#0A0A0A]"
        >
          [!] {error}
        </div>
      )}

      <div className="space-y-6">
        {/* Title */}
        <div>
          <label
            htmlFor="event-title"
            className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
          >
            Session title *
          </label>
          <input
            id="event-title"
            type="text"
            required
            placeholder="Saturday Easy 5K + Coffee at Marina Barrage"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
          />
        </div>

        {/* Category pills */}
        <div>
          <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]">
            Category
          </span>
          <div className="mt-2 flex flex-wrap gap-2">
            {DIRECTORY_CATEGORIES.map((cat) => {
              const active = category === cat.slug
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => setCategory(cat.slug)}
                  className={`h-10 rounded-[2px] border-[1.5px] border-[#0A0A0A] px-3.5 font-mono text-xs font-bold uppercase tracking-wider transition-all ${
                    active
                      ? 'bg-[#0038FF] text-white shadow-[2px_2px_0_#0A0A0A]'
                      : 'bg-white text-[#0A0A0A] hover:bg-[#E6ECFF] hover:text-[#0038FF]'
                  }`}
                >
                  {cat.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Date & Time (SGT) */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="event-date"
              className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
            >
              Date (SGT) *
            </label>
            <input
              id="event-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 font-mono text-sm text-[#0A0A0A] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
            />
          </div>

          <div>
            <label
              htmlFor="event-start"
              className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
            >
              Start time *
            </label>
            <input
              id="event-start"
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 font-mono text-sm text-[#0A0A0A] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
            />
          </div>

          <div>
            <label
              htmlFor="event-end"
              className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
            >
              End time <span className="font-normal text-[#737373]">(opt)</span>
            </label>
            <input
              id="event-end"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 font-mono text-sm text-[#0A0A0A] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
            />
          </div>
        </div>

        {/* Location */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="event-location"
              className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
            >
              Meeting spot / venue *
            </label>
            <input
              id="event-location"
              type="text"
              required
              placeholder="Marina Barrage Green Roof"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
            />
          </div>

          <div>
            <label
              htmlFor="event-location-url"
              className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
            >
              Google Maps link <span className="font-normal text-[#737373]">(opt)</span>
            </label>
            <input
              id="event-location-url"
              type="url"
              placeholder="https://maps.google.com/..."
              value={locationUrl}
              onChange={(e) => setLocationUrl(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
            />
          </div>
        </div>

        {/* Capacity & Price */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="event-capacity"
              className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
            >
              Capacity cap <span className="font-normal text-[#737373]">(auto-waitlist)</span>
            </label>
            <input
              id="event-capacity"
              type="number"
              min={1}
              max={5000}
              inputMode="numeric"
              placeholder="25"
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 font-mono text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
            />
          </div>

          <div>
            <label
              htmlFor="event-price"
              className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
            >
              Ticket price (SGD) <span className="font-normal text-[#737373]">(0 = Free)</span>
            </label>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-[#525252]">
                S$
              </span>
              <input
                id="event-price"
                type="number"
                min={0}
                max={2000}
                step="0.50"
                inputMode="decimal"
                value={priceDollars}
                onChange={(e) => setPriceDollars(e.target.value)}
                className="h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white pl-9 pr-3.5 font-mono text-sm text-[#0A0A0A] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
              />
            </div>
            <p className="mt-1.5 font-mono text-[10px] uppercase text-[#525252]">
              {isPaid
                ? 'Card & PayNow in SGD · 15-min checkout hold + auto-waitlist'
                : 'Free instant QR bib pass + .ics calendar file'}
            </p>
          </div>
        </div>

        {/* Description */}
        <div>
          <label
            htmlFor="event-description"
            className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
          >
            What to expect / bring <span className="font-normal text-[#737373]">(opt)</span>
          </label>
          <textarea
            id="event-description"
            rows={3}
            placeholder="Pace groups from 5:30 to 7:00/km, bag drop available, post-run kopi nearby."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1.5 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 py-2.5 text-sm text-[#0A0A0A] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
          />
        </div>

        {/* Optional directory club link */}
        {communities.length > 0 && (
          <div>
            <label
              htmlFor="event-community"
              className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]"
            >
              Link to directory club <span className="font-normal text-[#737373]">(opt)</span>
            </label>
            <select
              id="event-community"
              value={communitySlug}
              onChange={(e) => setCommunitySlug(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-[2px] border-[1.5px] border-[#0A0A0A] bg-white px-3.5 text-sm text-[#0A0A0A] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
            >
              <option value="">Standalone event (no directory club)</option>
              {communities.map((club) => (
                <option key={club.slug} value={club.slug}>
                  {club.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Liability Waiver collapsible */}
        <div className="rounded-[2px] border border-[#0A0A0A] bg-[#F6F5F0] p-4">
          <button
            type="button"
            onClick={() => setShowWaiverEditor((prev) => !prev)}
            className="flex w-full items-center justify-between text-left"
          >
            <div>
              <p className="font-mono text-xs font-bold uppercase text-[#0A0A0A]">
                [✓] 1-tap liability waiver included
              </p>
              <p className="mt-0.5 text-xs text-[#525252]">
                Every attendee must accept before confirming. Timestamp logged on roster &amp; CSV.
              </p>
            </div>
            <span className="ml-3 inline-flex items-center gap-1 font-mono text-xs font-bold uppercase text-[#0038FF]">
              {showWaiverEditor ? 'Hide' : 'Edit'}
              {showWaiverEditor ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>

          {showWaiverEditor && (
            <textarea
              rows={4}
              value={waiverText}
              onChange={(e) => setWaiverText(e.target.value)}
              className="mt-3 w-full rounded-[2px] border border-[#0A0A0A] bg-white p-3 text-xs leading-relaxed text-[#262626] focus:outline-none focus:ring-2 focus:ring-[#CCFF00]"
            />
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="zine-btn mt-8 inline-flex h-12 w-full items-center justify-center gap-2 bg-[#CCFF00] px-6 font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#CCFF00] disabled:opacity-50"
      >
        {submitting ? 'Publishing event...' : 'Publish event & get share link'}
        {!submitting && <ArrowRight className="h-4 w-4" />}
      </button>
    </form>
  )
}
