import { formatSgEventDateTime, formatSgd } from '@/lib/hosted-events'

export interface CuratedCoverPreset {
  id: string
  label: string
  category: string
  src: string
}

export const CURATED_COVER_PRESETS: CuratedCoverPreset[] = [
  {
    id: 'run-club-sunrise',
    label: 'Sunrise Run Crew',
    category: 'running',
    src: '/images/hero/run-club.jpg',
  },
  {
    id: 'ecp-run',
    label: 'East Coast Run',
    category: 'running',
    src: '/images/communities/east-coast-park-parkrun.jpg',
  },
  {
    id: 'slowflo-run',
    label: 'Easy Pace Social',
    category: 'running',
    src: '/images/communities/slowflo-run-club.jpg',
  },
  {
    id: 'padel-rally',
    label: 'Padel Social',
    category: 'racquet-sports',
    src: '/images/communities/padel-game-match-social.jpg',
  },
  {
    id: 'pickleball-courts',
    label: 'Pickleball Mixer',
    category: 'racquet-sports',
    src: '/images/communities/singapore-pickleball-meetup-group.jpg',
  },
  {
    id: 'mat-pilates',
    label: 'Outdoor Pilates',
    category: 'pilates',
    src: '/images/communities/singapore-sosh-pilates.jpg',
  },
  {
    id: 'social-pilates',
    label: 'Sculpt & Flow',
    category: 'pilates',
    src: '/images/communities/social-bellas-pilates.jpg',
  },
  {
    id: 'chill-movement',
    label: 'Chill Movement',
    category: 'social-fitness',
    src: '/images/communities/chill-movement.jpg',
  },
  {
    id: 'outdoor-strength',
    label: 'Outdoor Crew',
    category: 'social-fitness',
    src: '/images/communities/fitfam-singapore.jpg',
  },
  {
    id: 'recovery-plunge',
    label: 'Recovery & Cold',
    category: 'social-fitness',
    src: '/images/hero/ice-bath.webp',
  },
]

export function getDefaultCoverForCategory(category: string): string {
  const normalized = category.toLowerCase()
  const match = CURATED_COVER_PRESETS.find((preset) => preset.category === normalized)
  return match?.src ?? CURATED_COVER_PRESETS[0].src
}

export interface SgPopularSpot {
  id: string
  name: string
  area: string
  mrt: string
  latitude: number
  longitude: number
  shelterNote: string
  googleMapsUrl: string
}

export const SG_POPULAR_SPOTS: SgPopularSpot[] = [
  {
    id: 'marina-barrage',
    name: 'Marina Barrage — Green Roof Courtyard',
    area: 'Marina Bay',
    mrt: 'Gardens by the Bay MRT',
    latitude: 1.2806,
    longitude: 103.8706,
    shelterNote: 'Covered gallery deck below roof',
    googleMapsUrl: 'https://maps.google.com/?q=1.2806,103.8706',
  },
  {
    id: 'ecp-area-c',
    name: 'East Coast Park — Carpark C2 / Parkland Green',
    area: 'East Coast',
    mrt: 'Marine Parade MRT',
    latitude: 1.3008,
    longitude: 103.9122,
    shelterNote: 'Parkland Green sheltered walkway',
    googleMapsUrl: 'https://maps.google.com/?q=1.3008,103.9122',
  },
  {
    id: 'kallang-wave',
    name: 'Singapore Sports Hub — 100PLUS Promenade',
    area: 'Kallang',
    mrt: 'Stadium MRT',
    latitude: 1.3039,
    longitude: 103.8744,
    shelterNote: 'Fully sheltered 888m track',
    googleMapsUrl: 'https://maps.google.com/?q=1.3039,103.8744',
  },
  {
    id: 'robertson-quay',
    name: 'Robertson Quay — Alkaff Bridge',
    area: 'CBD / River',
    mrt: 'Fort Canning MRT',
    latitude: 1.2903,
    longitude: 103.8384,
    shelterNote: 'Riverside shophouse walkways',
    googleMapsUrl: 'https://maps.google.com/?q=1.2903,103.8384',
  },
  {
    id: 'fort-canning',
    name: 'Fort Canning Park — Main Lawn',
    area: 'CBD / River',
    mrt: 'Dhoby Ghaut MRT',
    latitude: 1.2946,
    longitude: 103.8461,
    shelterNote: 'Fort Canning Centre covered verandah',
    googleMapsUrl: 'https://maps.google.com/?q=1.2946,103.8461',
  },
  {
    id: 'macritchie',
    name: 'MacRitchie Reservoir — Mushroom Cafe',
    area: 'MacRitchie',
    mrt: 'Caldecott MRT',
    latitude: 1.3422,
    longitude: 103.8355,
    shelterNote: 'Amenities pavilion at trailhead',
    googleMapsUrl: 'https://maps.google.com/?q=1.3422,103.8355',
  },
  {
    id: 'botanic-gardens',
    name: 'Singapore Botanic Gardens — Tanglin Gate',
    area: 'Central',
    mrt: 'Napier MRT',
    latitude: 1.3138,
    longitude: 103.8159,
    shelterNote: 'Visitor Centre sheltered courtyard',
    googleMapsUrl: 'https://maps.google.com/?q=1.3138,103.8159',
  },
  {
    id: 'promontory',
    name: 'The Promontory @ Marina Bay',
    area: 'Marina Bay',
    mrt: 'Downtown MRT',
    latitude: 1.2816,
    longitude: 103.8548,
    shelterNote: 'MBFC Tower 2 sheltered plaza',
    googleMapsUrl: 'https://maps.google.com/?q=1.2816,103.8548',
  },
  {
    id: 'the-cage-kallang',
    name: 'The Cage Sports Park — Kallang',
    area: 'Kallang',
    mrt: 'Mountbatten MRT',
    latitude: 1.3095,
    longitude: 103.8768,
    shelterNote: 'Covered roof courts',
    googleMapsUrl: 'https://maps.google.com/?q=1.3095,103.8768',
  },
  {
    id: 'sentosa-siloso',
    name: 'Sentosa — Siloso Beach Deck',
    area: 'Sentosa',
    mrt: 'Beach Station',
    latitude: 1.2546,
    longitude: 103.8132,
    shelterNote: 'Beach station sheltered concourse',
    googleMapsUrl: 'https://maps.google.com/?q=1.2546,103.8132',
  },
  {
    id: 'bishan-park',
    name: 'Bishan-Ang Mo Kio Park — McDonald’s Lawn',
    area: 'Central',
    mrt: 'Bishan MRT',
    latitude: 1.3638,
    longitude: 103.8453,
    shelterNote: 'Park pavilion shelters',
    googleMapsUrl: 'https://maps.google.com/?q=1.3638,103.8453',
  },
  {
    id: 'west-coast-park',
    name: 'West Coast Park — Carpark 3 Lawn',
    area: 'West',
    mrt: 'Clementi MRT',
    latitude: 1.2923,
    longitude: 103.7654,
    shelterNote: 'Grand Lawn sheltered pavilion',
    googleMapsUrl: 'https://maps.google.com/?q=1.2923,103.7654',
  },
  {
    id: 'punggol-waterway',
    name: 'Punggol Waterway Park — Jewel Bridge',
    area: 'North-East',
    mrt: 'Punggol MRT',
    latitude: 1.4102,
    longitude: 103.9068,
    shelterNote: 'Waterway Point sheltered plaza',
    googleMapsUrl: 'https://maps.google.com/?q=1.4102,103.9068',
  },
  {
    id: 'bedok-reservoir',
    name: 'Bedok Reservoir Park — Carpark A Deck',
    area: 'East',
    mrt: 'Bedok North MRT',
    latitude: 1.3396,
    longitude: 103.9242,
    shelterNote: 'Waterfront shelter pavilions',
    googleMapsUrl: 'https://maps.google.com/?q=1.3396,103.9242',
  },
]

export const PACE_LEVEL_PRESETS: Record<string, string[]> = {
  running: ['All paces · No-drop', '6:30–7:00/km Conversational', '5:30–6:00/km Steady', 'Tempo / Intervals'],
  'racquet-sports': ['All levels · Social rally', 'Beginner friendly', 'Intermediate (DUPR 3.0+)', 'Competitive matchplay'],
  pilates: ['All levels · Mat flow', 'Beginner friendly', 'Sculpt & core burn', 'Mobility + stretch'],
  'social-fitness': ['All levels welcome', 'Beginner / Chill pace', 'High energy circuit', 'Recovery & breathwork'],
}

export const SWEAT_LOGISTICS_CHIPS = [
  'Bag drop',
  'Coffee after',
  'BYO mat',
  'Rackets provided',
  'Water refill',
  'No-drop pace',
  'Bring towel',
  'Shower nearby',
] as const

export const WET_WEATHER_PRESETS = [
  'Sheltered backup',
  'Rain or shine',
  'Delay 15m if lightning',
  'Cancel if heavy rain',
] as const

export function buildWhatsAppBlastMessage(params: {
  title: string
  startsAt: Date | string
  endsAt?: Date | string | null
  locationName: string
  priceCents: number
  spotsLeft: number | null
  capacity: number | null
  paceOrLevel?: string | null
  sweatTags?: string[]
  publicUrl: string
  statusNote?: string | null
}): string {
  const { dateLabel, timeLabel } = formatSgEventDateTime(params.startsAt, params.endsAt)
  const priceLabel = formatSgd(params.priceCents)
  const spotsLine =
    params.capacity === null
      ? 'Open spots'
      : params.spotsLeft === 0
        ? `Full (${params.capacity}/${params.capacity}) · Auto-waitlist open`
        : `${params.spotsLeft} of ${params.capacity} spots left`

  const lines: string[] = [
    `*${params.title}*`,
    `📅 ${dateLabel} · ${timeLabel}`,
    `📍 ${params.locationName}`,
    `🎟️ ${priceLabel} · ${spotsLine}`,
  ]

  const metaBits = [
    params.paceOrLevel?.trim(),
    ...(params.sweatTags ?? []).slice(0, 3),
  ].filter(Boolean)

  if (metaBits.length > 0) {
    lines.push(`⚡ ${metaBits.join(' · ')}`)
  }

  if (params.statusNote?.trim()) {
    lines.push(`🌦️ Update: ${params.statusNote.trim()}`)
  }

  lines.push('', `RSVP + 1-tap waiver here:`, params.publicUrl)

  return lines.join('\n')
}
