import { describe, expect, it } from 'vitest'
import { validateSessionForm } from '@/lib/session-form'

const now = Date.parse('2026-12-16T16:00:00Z') // 17 Dec at midnight in Singapore
const draft = {
  title: 'Morning run',
  date: '2026-12-17',
  startTime: '07:30',
  endTime: '09:00',
  locationName: 'Marina Barrage',
  locationUrl: '',
  routeUrl: '',
  capacity: '',
  priceDollars: '',
}

function check(values: Partial<Parameters<typeof validateSessionForm>[0]>) {
  return validateSessionForm({ ...draft, ...values }, now)?.field
}

describe('new session validation', () => {
  it('accepts a free session without an end time, capacity, groups or links', () => {
    expect(validateSessionForm({ ...draft, endTime: '' }, now)).toBeNull()
  })

  it('identifies the first invalid field using Singapore calendar dates and times', () => {
    expect(check({ title: ' a ', date: '' })).toBe('event-title')
    expect(check({ date: '2026-12-16', startTime: '23:59' })).toBe('event-date')
    expect(check({ startTime: '00:00' })).toBe('event-start')
    expect(check({ startTime: '00:01' })).toBeUndefined()
    expect(check({ startTime: '24:00' })).toBe('event-start')
    expect(check({ endTime: '07:30' })).toBe('event-end')
    expect(check({ endTime: '05:00' })).toBe('event-end')
    expect(check({ endTime: '10:60' })).toBe('event-end')
    expect(check({ date: '2027-02-29' })).toBe('event-date')
    expect(check({ date: '2028-02-29' })).toBeUndefined()
  })

  it('allows optional web links but flags the right input for each bad link', () => {
    expect(check({ locationName: ' A ' })).toBe('event-location')
    expect(check({ latitude: 1.28, longitude: 103.87 })).toBeUndefined()
    expect(check({ latitude: 3.12, longitude: 101.68 })).toBe('event-location')
    expect(check({ locationUrl: 'maps.google.com/venue' })).toBe('event-location-url')
    expect(check({ routeUrl: 'javascript:void(0)' })).toBe('event-route-url')
    expect(check({ routeUrl: 'https://' })).toBe('event-route-url')
    expect(
      check({
        locationUrl: ' https://maps.google.com/?q=Marina+Barrage ',
        routeUrl: 'http://route.example/',
      }),
    ).toBeUndefined()
  })

  it('accepts free or paid tickets from fifty cents to S$2,000 without rounding', () => {
    for (const priceDollars of ['0', '0.00', '.5', '0.50', '19.99', '2000.00']) {
      expect(check({ priceDollars })).toBeUndefined()
    }
    for (const priceDollars of ['-5', '0.49', '1.999', '2000.01', '£1', 'Infinity', '9e1']) {
      expect(check({ priceDollars })).toBe('event-price')
    }
    for (const capacity of ['1', '5000', ' ']) expect(check({ capacity })).toBeUndefined()
    for (const capacity of ['0', '-3', '3.5', '5001', 'abc'])
      expect(check({ capacity })).toBe('event-capacity')
  })

  it('checks each group instead of the hidden flat capacity and prevents silent duplicates', () => {
    const open = { label: 'All paces', capacity: null }
    const group = { label: '10K', capacity: 12 }
    expect(check({ capacity: '0', groupBuckets: [open, group] })).toBeUndefined()
    expect(check({ groupBuckets: [open, { ...group, label: ' ALL Paces ' }] })).toBe(
      'event-group-label-1',
    )
    expect(check({ groupBuckets: [{ ...open, label: '' }] })).toBe('event-group-label-0')
    expect(check({ groupBuckets: [open, { ...group, capacity: 5001 }] })).toBe(
      'event-group-capacity-1',
    )
    expect(
      check({ groupBuckets: Array.from({ length: 7 }, (_, i) => ({ ...open, label: String(i) })) }),
    ).toBe('event-group-label-6')
  })

  it('enforces text limits, repeat and cutoff settings before sign-in', () => {
    expect(check({ title: 'x'.repeat(121) })).toBe('event-title')
    expect(check({ locationName: 'x'.repeat(161) })).toBe('event-location')
    expect(check({ description: 'x'.repeat(2001) })).toBe('event-description')
    expect(check({ paceOrLevel: 'x'.repeat(81) })).toBe('pace-level')
    expect(check({ wetWeatherPlan: 'x'.repeat(81) })).toBe('event-weather')
    expect(check({ waiverText: 'x'.repeat(4001) })).toBe('event-waiver')
    expect(check({ sweatTags: Array(9).fill('Run') })).toBe('event-tags')
    expect(check({ repeatWeeks: 5 })).toBe('event-repeat')
    expect(check({ cancelCutoffHours: 169 })).toBe('event-cutoff')
    expect(
      check({
        coverImage: '/images/hero-2.jpg',
        description: 'x'.repeat(2000),
        repeatWeeks: 4,
        cancelCutoffHours: null,
      }),
    ).toBeUndefined()
    expect(check({ coverImage: 'https://example.org/' + 'x'.repeat(500) })).toBe('event-cover-url')
  })
})
