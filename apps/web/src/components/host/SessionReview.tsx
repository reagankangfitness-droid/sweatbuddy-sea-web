import { CalendarDays, CloudRain, MapPin, Users } from 'lucide-react'
import { EventCoverVisual } from '@/components/events/EventCoverVisual'
import { getCategoryLabel } from '@/lib/directory-constants'
import {
  DEFAULT_WAIVER_TEXT,
  formatSgd,
  formatSgEventDateTime,
  parseEventGroupBuckets,
  type EventGroupBucket,
} from '@/lib/hosted-events'
import { isPosterCover } from '@/lib/poster-studio'
import type { SavedDraftPayload } from './LumaEventComposer'

function spotCount(count: number | null): string {
  if (!count || count < 1) return 'Unlimited'
  return count === 1 ? '1 spot' : `${count} spots`
}

// Group limits replace the standalone capacity when the session is published.
export function sessionCapacityLabel(capacity: string, groups: EventGroupBucket[]): string {
  const buckets = parseEventGroupBuckets(groups)
  if (!buckets.length) return spotCount(Number(capacity))
  if (buckets.some((group) => group.capacity === null)) return 'Unlimited'
  return spotCount(buckets.reduce((total, group) => total + (group.capacity ?? 0), 0))
}

export function SessionReview({
  session,
  hostName,
}: {
  session: SavedDraftPayload
  hostName?: string
}) {
  const { dateLabel, timeLabel } = formatSgEventDateTime(
    `${session.date}T${session.startTime}:00+08:00`,
    session.endTime ? `${session.date}T${session.endTime}:00+08:00` : null,
  )
  const groups = parseEventGroupBuckets(session.groupBuckets)
  const price = formatSgd(Math.round(Number(session.priceDollars) * 100))
  const details = [
    session.paceOrLevel.trim(),
    ...session.sweatTags,
    session.soloFriendly && 'Solo-friendly',
  ].filter(Boolean)
  const cutoff = session.cancelCutoffHours

  return (
    <section
      aria-label="Guest preview"
      className="grid items-start gap-6 bg-[#FAF9F6] text-[#0A0A0A] [overflow-wrap:anywhere] md:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] md:gap-8 lg:gap-12"
    >
      <div
        className={`overflow-hidden rounded-2xl bg-black/5 md:aspect-square ${isPosterCover(session.coverImage) ? 'aspect-square' : 'aspect-[1.85/1]'}`}
      >
        <EventCoverVisual
          coverImage={session.coverImage}
          title={session.title.trim()}
          category={session.category}
          subtitle={session.locationName.trim()}
          dateLabel={dateLabel}
          badgeLabel={price}
          size="poster"
        />
      </div>

      <div className="min-w-0">
        <p className="text-sm font-medium text-[#585953]">
          {getCategoryLabel(session.category)} ·{' '}
          {session.listedOnMap ? 'Public on the map' : 'Link only'}
        </p>
        <h2 className="mt-2 text-balance text-3xl font-semibold leading-[1.06] tracking-[-0.045em] sm:text-4xl lg:text-[42px]">
          {session.title.trim()}
        </h2>
        {hostName?.trim() && (
          <p className="mt-2 text-sm text-[#585953]">Hosted by {hostName.trim()}</p>
        )}

        <ul className="mt-6 space-y-3.5 text-[15px] leading-snug sm:text-base">
          <li className="flex items-start gap-3">
            <CalendarDays className="mt-0.5 h-[18px] w-[18px] shrink-0" aria-hidden />
            <div>
              <p className="font-medium">{dateLabel}</p>
              <p>{timeLabel}</p>
              {session.repeatWeeks > 1 && (
                <p className="mt-1 text-sm text-[#585953]">
                  Weekly for {session.repeatWeeks} sessions
                </p>
              )}
            </div>
          </li>
          <li className="flex items-start gap-3">
            <MapPin className="mt-0.5 h-[18px] w-[18px] shrink-0" aria-hidden />
            <div>
              <p>{session.locationName.trim()}</p>
              {(session.locationUrl.trim() || session.routeUrl.trim()) && (
                <details className="mt-1 text-sm text-[#585953]">
                  <summary className="cursor-pointer hover:underline">
                    Meeting point and route links
                  </summary>
                  {session.locationUrl.trim() && (
                    <p className="mt-1">Map · {session.locationUrl.trim()}</p>
                  )}
                  {session.routeUrl.trim() && (
                    <p className="mt-1">Route · {session.routeUrl.trim()}</p>
                  )}
                </details>
              )}
            </div>
          </li>
          <li className="flex items-start gap-3">
            <Users className="mt-0.5 h-[18px] w-[18px] shrink-0" aria-hidden />
            <div className="min-w-0 flex-1">
              <p>
                {sessionCapacityLabel(session.capacity, groups)} · {price}
              </p>
              {groups.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm text-[#585953]" aria-label="Group capacities">
                  {groups.map((group) => (
                    <li key={group.label} className="flex justify-between gap-3">
                      <span>{group.label}</span>
                      <span className="shrink-0 tabular-nums">{spotCount(group.capacity)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        </ul>

        {details.length > 0 && (
          <p className="mt-4 text-sm leading-relaxed text-[#585953]">{details.join(' · ')}</p>
        )}
        {session.description.trim() && (
          <p className="mt-5 whitespace-pre-line text-[15px] leading-relaxed">
            {session.description.trim()}
          </p>
        )}
        {session.wetWeatherPlan.trim() && (
          <div className="mt-4 flex items-start gap-3 text-sm leading-relaxed">
            <CloudRain className="mt-0.5 h-[18px] w-[18px] shrink-0" aria-hidden />
            <p>
              <span className="font-semibold">If it rains</span> · {session.wetWeatherPlan.trim()}
            </p>
          </div>
        )}

        <div className="mt-6 space-y-1.5 border-t border-black/10 pt-4 text-sm leading-relaxed text-[#585953]">
          <details>
            <summary className="cursor-pointer font-medium text-[#0A0A0A] hover:underline">
              Liability waiver required
            </summary>
            <p className="mt-2 whitespace-pre-line">
              {session.waiverText.trim() || DEFAULT_WAIVER_TEXT}
            </p>
          </details>
          {session.requireEmergencyContact && (
            <p>Emergency contact name and phone number required.</p>
          )}
          {cutoff !== null && cutoff > 0 && (
            <p>
              Cancel at least {cutoff} {cutoff === 1 ? 'hour' : 'hours'} before the session starts.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
