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
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-black/10 bg-white p-6 sm:p-8"
      noValidate
    >
      {error && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-black/20 bg-[#F6F6F5] px-4 py-3 text-sm text-[#0A0A0A]"
        >
          {error}
        </div>
      )}

      <div className="space-y-6">
        {/* Title */}
        <div>
          <label htmlFor="event-title" className="block text-xs font-semibold text-[#0A0A0A]">
            Session title <span className="text-[#737373]">*</span>
          </label>
          <input
            id="event-title"
            type="text"
            required
            placeholder="Saturday Easy 5K + Coffee at Marina Barrage"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>

        {/* Category pills */}
        <div>
          <span className="block text-xs font-semibold text-[#0A0A0A]">Category</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {DIRECTORY_CATEGORIES.map((cat) => {
              const active = category === cat.slug
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => setCategory(cat.slug)}
                  className={`h-10 rounded-full px-4 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#0A0A0A] text-white'
                      : 'border border-black/15 bg-white text-[#404040] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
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
            <label htmlFor="event-date" className="block text-xs font-semibold text-[#0A0A0A]">
              Date (SGT) <span className="text-[#737373]">*</span>
            </label>
            <input
              id="event-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="event-start" className="block text-xs font-semibold text-[#0A0A0A]">
              Start time <span className="text-[#737373]">*</span>
            </label>
            <input
              id="event-start"
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="event-end" className="block text-xs font-semibold text-[#0A0A0A]">
              End time <span className="font-normal text-[#737373]">(optional)</span>
            </label>
            <input
              id="event-end"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>
        </div>

        {/* Location */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="event-location" className="block text-xs font-semibold text-[#0A0A0A]">
              Meeting spot / venue <span className="text-[#737373]">*</span>
            </label>
            <input
              id="event-location"
              type="text"
              required
              placeholder="Marina Barrage Green Roof"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="event-location-url"
              className="block text-xs font-semibold text-[#0A0A0A]"
            >
              Google Maps link <span className="font-normal text-[#737373]">(optional)</span>
            </label>
            <input
              id="event-location-url"
              type="url"
              placeholder="https://maps.google.com/..."
              value={locationUrl}
              onChange={(e) => setLocationUrl(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>
        </div>

        {/* Capacity & Price */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="event-capacity" className="block text-xs font-semibold text-[#0A0A0A]">
              Capacity cap <span className="font-normal text-[#737373]">(blank = unlimited)</span>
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
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="event-price" className="block text-xs font-semibold text-[#0A0A0A]">
              Ticket price (SGD) <span className="font-normal text-[#737373]">(0 = Free)</span>
            </label>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-[#737373]">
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
                className="h-11 w-full rounded-xl border border-black/15 bg-white pl-9 pr-3.5 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
            <p className="mt-1.5 text-[11px] text-[#737373]">
              {isPaid
                ? 'Checkout supports Card & PayNow in SGD. Holds spots for 15 minutes during payment.'
                : 'Free RSVP issues an instant QR ticket and .ics calendar pass.'}
            </p>
          </div>
        </div>

        {/* Description */}
        <div>
          <label htmlFor="event-description" className="block text-xs font-semibold text-[#0A0A0A]">
            What to expect / bring <span className="font-normal text-[#737373]">(optional)</span>
          </label>
          <textarea
            id="event-description"
            rows={3}
            placeholder="Pace groups from 5:30 to 7:00/km, bag drop available, post-run kopi nearby."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm text-[#0A0A0A] placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>

        {/* Optional directory club link */}
        {communities.length > 0 && (
          <div>
            <label htmlFor="event-community" className="block text-xs font-semibold text-[#0A0A0A]">
              Link to directory club <span className="font-normal text-[#737373]">(optional)</span>
            </label>
            <select
              id="event-community"
              value={communitySlug}
              onChange={(e) => setCommunitySlug(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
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
        <div className="rounded-xl border border-black/10 bg-[#F6F6F5] p-4">
          <button
            type="button"
            onClick={() => setShowWaiverEditor((prev) => !prev)}
            className="flex w-full items-center justify-between text-left"
          >
            <div>
              <p className="text-xs font-semibold text-[#0A0A0A]">
                1-tap liability waiver (included)
              </p>
              <p className="mt-0.5 text-xs text-[#525252]">
                Every attendee must accept before confirming. Timestamp logged on roster.
              </p>
            </div>
            <span className="ml-3 inline-flex items-center gap-1 text-xs font-medium text-[#0A0A0A]">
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
              className="mt-3 w-full rounded-xl border border-black/15 bg-white p-3 text-xs leading-relaxed text-[#262626] focus:border-[#0A0A0A] focus:outline-none"
            />
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#262626] disabled:opacity-50"
      >
        {submitting ? 'Publishing event...' : 'Publish event & get share link'}
        {!submitting && <ArrowRight className="h-4 w-4" />}
      </button>
    </form>
  )
}
