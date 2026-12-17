import { EVENT_TIMEZONE as sg } from '@/lib/event-dates'
import type { PassportRole } from '@/lib/irl-passport'

export function passportPath(role: PassportRole, month?: string, stamp?: string) {
  const query = new URLSearchParams()
  if (role === 'hosted') query.set('view', 'hosted')
  if (month) query.set('month', month)
  if (stamp) query.set('stamp', stamp)
  return '/me/passport' + (query.size ? '?' + query.toString() : '')
}

export function duration(mins: number) {
  const hours = Math.floor(mins / 60)
  const remainder = mins % 60
  return [hours ? hours + 'h' : '', remainder || !hours ? remainder + 'm' : '']
    .filter(Boolean)
    .join(' ')
}

export function count(n: number, noun: string, plural = noun + 's') {
  return n + ' ' + (n === 1 ? noun : plural)
}

const dateLabel = new Intl.DateTimeFormat('en-SG', {
  timeZone: sg,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const shortLabel = new Intl.DateTimeFormat('en-SG', {
  timeZone: sg,
  day: 'numeric',
  month: 'short',
})
const timeLabel = new Intl.DateTimeFormat('en-US', {
  timeZone: sg,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})
export const day = (iso: string) => shortLabel.format(new Date(iso))
export const date = (iso: string) => dateLabel.format(new Date(iso))
export const time = (iso: string) => timeLabel.format(new Date(iso)).toLowerCase()
export const monthLabel = (month: string, compact = false) =>
  new Date(month + '-01T00:00:00+08:00').toLocaleDateString('en-SG', {
    timeZone: sg,
    month: compact ? 'short' : 'long',
    year: 'numeric',
  })
