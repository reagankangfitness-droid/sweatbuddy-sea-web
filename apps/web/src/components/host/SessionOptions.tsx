'use client'

import { useLayoutEffect, useState, type ReactNode } from 'react'
import { AlignLeft, Check, ChevronDown, Plus, Settings2, Trash2 } from 'lucide-react'
import {
  DEFAULT_GROUP_TEMPLATES,
  DEFAULT_WAIVER_TEXT,
  type EventGroupBucket,
} from '@/lib/hosted-events'
import { PACE_LEVEL_PRESETS, SWEAT_LOGISTICS_CHIPS, WET_WEATHER_PRESETS } from '@/lib/sg-spots'
import type { ComposerCommunityOption, SavedDraftPayload } from './LumaEventComposer'

interface SessionOptionsProps {
  draft: SavedDraftPayload
  communities: ComposerCommunityOption[]
  onChange: (changes: Partial<SavedDraftPayload>) => void
  issue?: { field: string; message: string } | null
}

const inputClass =
  'block min-h-11 w-full min-w-0 rounded-xl border border-black/15 bg-white px-3 py-2.5 text-base font-normal text-[#0A0A0A] placeholder:text-[#737373] focus:border-black focus:ring-1 focus:ring-black aria-invalid:border-red-600 sm:text-sm'
const labelClass = 'mb-2 block text-sm font-medium tracking-[-0.01em]'
const choiceClass =
  'inline-flex min-h-11 items-center gap-1.5 rounded-full border border-black/15 bg-white px-3 py-2 text-left text-[13px] leading-snug text-[#404040] hover:border-black/50 aria-pressed:border-black aria-pressed:bg-[#0A0A0A] aria-pressed:text-white disabled:opacity-50'
const secondary = 'text-[13px] leading-snug text-[#585953]'

function OptionPanel({
  id,
  title,
  subtitle,
  icon,
  revealField,
  children,
}: {
  id: string
  title: string
  subtitle: string
  icon: ReactNode
  revealField?: { field: string; message: string } | null
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  useLayoutEffect(() => {
    if (revealField) setOpen(true)
  }, [revealField])

  return (
    <div>
      <button
        type="button"
        id={id}
        aria-expanded={open}
        aria-controls={id + '-fields'}
        aria-label={title}
        aria-describedby={id + '-summary'}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 py-3.5 text-left hover:text-black/75"
      >
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium leading-snug tracking-[-0.02em]">
            {title}
          </span>
          <span id={id + '-summary'} className="mt-0.5 block text-xs leading-snug text-[#585953]">
            {subtitle}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <div id={id + '-fields'} hidden={!open} className="space-y-5 pb-5 pt-1">
        {open && children}
      </div>
    </div>
  )
}

function SettingSwitch({
  label,
  hint,
  checked,
  onToggle,
}: {
  label: string
  hint: string
  checked: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="flex min-h-11 w-full items-center justify-between gap-4 text-left"
    >
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className={secondary}>{hint}</span>
      </span>
      <span
        className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-1 ${checked ? 'justify-end bg-black' : 'bg-black/25'}`}
      >
        <span className="h-4 w-4 rounded-full bg-white" />
      </span>
    </button>
  )
}

export function SessionOptions({ draft, communities, onChange, issue }: SessionOptionsProps) {
  const invalidField = issue?.field
  const errorFor = (...ids: string[]) =>
    issue && ids.includes(issue.field) ? (
      <p role="alert" id="session-error" className="mt-1.5 text-sm text-red-800">
        {issue.message}
      </p>
    ) : null
  const { category, groupBuckets: groups, sweatTags: tags, cancelCutoffHours: cutoff } = draft
  const paceOptions = PACE_LEVEL_PRESETS[category] ?? PACE_LEVEL_PRESETS['social-fitness']
  const tagsToShow = [...new Set([...SWEAT_LOGISTICS_CHIPS, ...tags])]
  const detailsError =
    invalidField?.startsWith('event-group-') ||
    ['event-description', 'event-weather', 'event-tags', 'pace-level', 'session-groups'].includes(
      invalidField ?? '',
    )
  const settingsError = ['event-cutoff', 'event-community', 'event-waiver'].includes(
    invalidField ?? '',
  )
  const settingsSummary = [
    'Waiver',
    draft.soloFriendly && 'Solo-friendly',
    draft.requireEmergencyContact && 'Emergency contact',
    cutoff ? `${cutoff}h cancellation cutoff` : 'Flexible cancellation',
    draft.communitySlug && 'Club linked',
  ]
    .filter(Boolean)
    .join(' · ')

  function updateGroup(index: number, changes: Partial<EventGroupBucket>) {
    onChange({
      groupBuckets: groups.map((group, i) => (i === index ? { ...group, ...changes } : group)),
    })
  }

  function addGroups() {
    const defaults = DEFAULT_GROUP_TEMPLATES[category] ?? DEFAULT_GROUP_TEMPLATES['social-fitness']
    onChange({ groupBuckets: defaults.map((group) => ({ ...group })) })
  }

  function appendGroup() {
    const labels = new Set(groups.map((group) => group.label.trim().toLowerCase()))
    let index = groups.length + 1
    while (labels.has(`group ${index}`)) index++
    onChange({ groupBuckets: [...groups, { label: `Group ${index}`, capacity: 15 }] })
  }

  return (
    <div className="divide-y divide-black/10 border-y border-black/10 text-[#0A0A0A] [overflow-wrap:anywhere]">
      <OptionPanel
        id="session-groups"
        title="More details"
        subtitle={`Description, pace, what to bring, rain plan and ${groups.length ? groups.length + (groups.length === 1 ? ' group' : ' groups') : 'groups'}`}
        icon={<AlignLeft className="h-[18px] w-[18px] shrink-0" aria-hidden />}
        revealField={detailsError ? issue : undefined}
      >
        <div>
          <label htmlFor="event-description" className={labelClass}>
            Description
          </label>
          <textarea
            id="event-description"
            rows={3}
            maxLength={2000}
            value={draft.description}
            aria-invalid={invalidField === 'event-description'}
            aria-describedby={invalidField === 'event-description' ? 'session-error' : undefined}
            placeholder="What will the session be like?"
            onChange={(e) => onChange({ description: e.target.value })}
            className={inputClass}
          />
          {errorFor('event-description')}
        </div>
        <div>
          <label htmlFor="pace-level" className={labelClass}>
            Pace or skill level
          </label>
          <input
            id="pace-level"
            type="text"
            maxLength={80}
            value={draft.paceOrLevel}
            aria-invalid={invalidField === 'pace-level'}
            aria-describedby={invalidField === 'pace-level' ? 'session-error' : undefined}
            placeholder="Choose a suggestion or enter your own"
            onChange={(e) => onChange({ paceOrLevel: e.target.value })}
            className={inputClass}
          />
          {errorFor('pace-level')}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {paceOptions.map((option) => (
              <button
                key={option}
                type="button"
                className={choiceClass}
                aria-pressed={option === draft.paceOrLevel}
                onClick={() =>
                  onChange({ paceOrLevel: option === draft.paceOrLevel ? '' : option })
                }
              >
                {option}
              </button>
            ))}
          </div>
        </div>
        <fieldset
          id="event-tags"
          tabIndex={-1}
          aria-invalid={invalidField === 'event-tags'}
          aria-describedby={invalidField === 'event-tags' ? 'session-error' : undefined}
          className="min-w-0"
        >
          <legend className={labelClass}>What to bring &amp; expect</legend>
          <div className="flex flex-wrap gap-1.5">
            {tagsToShow.map((tag) => {
              const active = tags.includes(tag)
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  disabled={!active && tags.length >= 8}
                  className={choiceClass}
                  onClick={() =>
                    onChange({ sweatTags: active ? tags.filter((t) => t !== tag) : [...tags, tag] })
                  }
                >
                  {active ? (
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  ) : (
                    <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  )}
                  {tag}
                </button>
              )
            })}
          </div>
        </fieldset>
        {errorFor('event-tags')}
        <div>
          <label htmlFor="event-weather" className={labelClass}>
            Wet-weather plan
          </label>
          <input
            id="event-weather"
            type="text"
            maxLength={80}
            value={draft.wetWeatherPlan}
            aria-invalid={invalidField === 'event-weather'}
            aria-describedby={invalidField === 'event-weather' ? 'session-error' : undefined}
            placeholder="What if it rains?"
            onChange={(e) => onChange({ wetWeatherPlan: e.target.value })}
            className={inputClass}
          />
          {errorFor('event-weather')}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {WET_WEATHER_PRESETS.map((plan) => (
              <button
                key={plan}
                type="button"
                className={choiceClass}
                aria-pressed={plan === draft.wetWeatherPlan}
                onClick={() =>
                  onChange({ wetWeatherPlan: plan === draft.wetWeatherPlan ? '' : plan })
                }
              >
                {plan}
              </button>
            ))}
          </div>
        </div>
        <fieldset className="min-w-0">
          <legend className="mb-1 text-sm font-medium">Wave groups</legend>
          <p className={secondary}>
            Guests choose a group when they sign up. Group limits replace the overall capacity.
          </p>
          {groups.length === 0 ? (
            <button type="button" onClick={addGroups} className={`mt-3 ${choiceClass}`}>
              <Plus className="h-4 w-4" aria-hidden /> Add groups
            </button>
          ) : (
            <div className="mt-3 space-y-2">
              <p className={secondary}>Leave spots blank for unlimited places.</p>
              {groups.map((group, idx) => {
                const labelId = 'event-group-label-' + idx
                const limitId = 'event-group-capacity-' + idx
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-[minmax(0,1fr)_5.25rem_2.75rem] items-end gap-2"
                  >
                    <label className="min-w-0">
                      <span className={idx === 0 ? 'mb-1 block text-xs font-medium' : 'sr-only'}>
                        Group name<span className="sr-only"> {idx + 1}</span>
                      </span>
                      <input
                        id={labelId}
                        type="text"
                        maxLength={48}
                        value={group.label}
                        aria-invalid={invalidField === labelId}
                        aria-describedby={invalidField === labelId ? 'session-error' : undefined}
                        placeholder="Group name"
                        className={inputClass}
                        onChange={(e) => updateGroup(idx, { label: e.target.value })}
                      />
                    </label>
                    <label>
                      <span className={idx === 0 ? 'mb-1 block text-xs font-medium' : 'sr-only'}>
                        Spots<span className="sr-only"> for group {idx + 1}</span>
                      </span>
                      <input
                        id={limitId}
                        type="number"
                        min={1}
                        max={5000}
                        step={1}
                        inputMode="numeric"
                        value={group.capacity ?? ''}
                        aria-invalid={invalidField === limitId}
                        aria-describedby={invalidField === limitId ? 'session-error' : undefined}
                        placeholder="Open"
                        className={inputClass}
                        onChange={(e) =>
                          updateGroup(idx, {
                            capacity: e.target.value === '' ? null : e.target.valueAsNumber,
                          })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      aria-label={`Remove group ${idx + 1}`}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-[#585953] hover:bg-black/5 hover:text-black"
                      onClick={() => onChange({ groupBuckets: groups.filter((_, i) => i !== idx) })}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                    {(invalidField === labelId || invalidField === limitId) && (
                      <div className="col-span-full">{errorFor(labelId, limitId)}</div>
                    )}
                  </div>
                )
              })}
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                {groups.length < 6 ? (
                  <button type="button" className={choiceClass} onClick={appendGroup}>
                    <Plus className="h-4 w-4" aria-hidden /> Add group
                  </button>
                ) : (
                  <span className={secondary}>Maximum 6 groups</span>
                )}
                <button
                  type="button"
                  className="min-h-11 text-[13px] text-[#585953] underline underline-offset-4 hover:text-black"
                  onClick={() => onChange({ groupBuckets: [] })}
                >
                  Back to single group
                </button>
              </div>
            </div>
          )}
        </fieldset>
      </OptionPanel>
      <OptionPanel
        id="session-settings"
        title="Settings"
        subtitle={settingsSummary}
        icon={<Settings2 className="h-[18px] w-[18px] shrink-0" aria-hidden />}
        revealField={settingsError ? issue : undefined}
      >
        <SettingSwitch
          label="Solo-friendly badge"
          hint="Let guests know they can come on their own."
          checked={draft.soloFriendly}
          onToggle={() => onChange({ soloFriendly: !draft.soloFriendly })}
        />
        <SettingSwitch
          label="Require emergency contact"
          hint="Guests provide a name and phone number at sign-up."
          checked={draft.requireEmergencyContact}
          onToggle={() => onChange({ requireEmergencyContact: !draft.requireEmergencyContact })}
        />
        <div>
          <label htmlFor="event-cutoff" className={labelClass}>
            Cancellation cutoff
          </label>
          <select
            id="event-cutoff"
            className={inputClass}
            value={cutoff ?? ''}
            aria-invalid={invalidField === 'event-cutoff'}
            aria-describedby={invalidField === 'event-cutoff' ? 'session-error' : undefined}
            onChange={(e) =>
              onChange({ cancelCutoffHours: e.target.value ? Number(e.target.value) : null })
            }
          >
            <option value="">Anytime</option>
            {[...new Set([6, 12, 24, ...(cutoff ? [cutoff] : [])])]
              .sort((a, b) => a - b)
              .map((hours) => (
                <option key={hours} value={hours}>
                  {hours} {hours === 1 ? 'hour' : 'hours'} before the start
                </option>
              ))}
          </select>
          {errorFor('event-cutoff')}
        </div>
        {(communities.length > 0 || draft.communitySlug || invalidField === 'event-community') && (
          <div>
            <label htmlFor="event-community" className={labelClass}>
              Link to a club
            </label>
            <select
              id="event-community"
              className={inputClass}
              value={draft.communitySlug}
              aria-invalid={invalidField === 'event-community'}
              aria-describedby={invalidField === 'event-community' ? 'session-error' : undefined}
              onChange={(e) => onChange({ communitySlug: e.target.value })}
            >
              <option value="">Standalone session</option>
              {draft.communitySlug &&
                !communities.some((club) => club.slug === draft.communitySlug) && (
                  <option value={draft.communitySlug} disabled>
                    {draft.communitySlug} (unavailable)
                  </option>
                )}
              {communities.map((club) => (
                <option key={club.slug} value={club.slug}>
                  {club.name}
                </option>
              ))}
            </select>
            {errorFor('event-community')}
          </div>
        )}
        <div>
          <label htmlFor="event-waiver" className={labelClass}>
            Liability waiver
          </label>
          <textarea
            id="event-waiver"
            rows={4}
            maxLength={4000}
            value={draft.waiverText}
            aria-invalid={invalidField === 'event-waiver'}
            aria-describedby={invalidField === 'event-waiver' ? 'session-error' : undefined}
            className={inputClass}
            placeholder={DEFAULT_WAIVER_TEXT}
            onChange={(e) => onChange({ waiverText: e.target.value })}
          />
          {errorFor('event-waiver')}
          <p className={secondary}>
            Guests sign this when they register. Leave blank to use the standard waiver.
          </p>
        </div>
      </OptionPanel>
    </div>
  )
}
