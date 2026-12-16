import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_WAIVER_TEXT } from '@/lib/hosted-events'
import type { SavedDraftPayload } from '../LumaEventComposer'
import { SessionReview, sessionCapacityLabel } from '../SessionReview'

vi.mock('@/lib/prisma', () => ({ prisma: {} }))

const draft: SavedDraftPayload = {
  title: 'Midnight run',
  description: 'Meet near the fountain.',
  category: 'running',
  communitySlug: '',
  date: '2027-01-01',
  startTime: '00:15',
  endTime: '01:30',
  locationName: 'Marina Barrage',
  locationUrl: '',
  routeUrl: '',
  latitude: null,
  longitude: null,
  coverImage: '/images/hero/run-club.jpg',
  listedOnMap: false,
  sweatTags: ['Coffee after'],
  paceOrLevel: 'All paces',
  wetWeatherPlan: 'Move to the shelter.',
  soloFriendly: true,
  requireEmergencyContact: true,
  cancelCutoffHours: 12,
  groupBuckets: [
    { label: 'Chill', capacity: 8 },
    { label: 'Tempo', capacity: 5 },
  ],
  repeatWeeks: 3,
  capacity: '25',
  priceDollars: '15.5',
  waiverText: 'Custom session waiver',
}

function review(session: SavedDraftPayload) {
  const root = document.createElement('div')
  root.innerHTML = renderToStaticMarkup(<SessionReview session={session} hostName="Morning Crew" />)
  return root
}

describe('session review', () => {
  it('accounts for unnamed, duplicate and uncapped groups just as publishing does', () => {
    expect(sessionCapacityLabel('', [])).toBe('Unlimited')
    expect(sessionCapacityLabel('1', [{ label: ' ', capacity: 4 }])).toBe('1 spot')
    expect(
      sessionCapacityLabel('30', [...draft.groupBuckets, { label: 'chill', capacity: 7 }]),
    ).toBe('13 spots')
    expect(
      sessionCapacityLabel('30', [...draft.groupBuckets, { label: 'Walk', capacity: null }]),
    ).toBe('Unlimited')
  })

  it('shows the Singapore date, group capacity, recurring details and requirements without RSVP actions', () => {
    const root = review(draft)
    const text = root.textContent?.replace(/\s+/g, ' ')
    expect(root.querySelector('button, form, a, input')).toBeNull()
    expect(root.querySelector('img')?.getAttribute('src')).toBe(draft.coverImage)
    expect(root.querySelector('h2')?.textContent).toBe(draft.title)
    expect(text).toMatch(/1 Jan 2027/)
    expect(text).toMatch(/12:15 am – 1:30 am SGT/i)
    for (const value of [
      'Morning Crew',
      'Link only',
      '3 sessions',
      '13 spots · S$15.50',
      'Chill',
      '8 spots',
      'Tempo',
      '5 spots',
      'Emergency contact',
      '12 hours',
      draft.waiverText,
      draft.description,
      draft.wetWeatherPlan,
      draft.locationName,
      draft.paceOrLevel,
      draft.sweatTags[0],
    ]) {
      expect(text).toContain(value)
    }
  })

  it('renders a themed poster, free admission and the default waiver without optional requirements', () => {
    const root = review({
      ...draft,
      coverImage: 'poster:swiss-flyer:mono',
      endTime: '',
      waiverText: '',
      requireEmergencyContact: false,
      cancelCutoffHours: null,
      listedOnMap: true,
      repeatWeeks: 1,
      groupBuckets: [],
      capacity: '',
      priceDollars: '0',
    })
    expect(root.querySelector('img')).toBeNull()
    expect(root.textContent).toContain('Unlimited · Free')
    expect(root.textContent).toContain(DEFAULT_WAIVER_TEXT)
    expect(root.textContent).toContain('Public on the map')
    expect(root.textContent).not.toMatch(/Emergency contact|Cancel at least|Weekly for|1:30/)
  })
})
