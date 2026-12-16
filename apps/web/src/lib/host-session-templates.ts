import { toSGDateStr } from '@/lib/event-dates'

function minutesAfterMidnight(time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

// Cards and the session editor share one set of defaults for each ?vibe= link.
export const HOST_SESSION_TEMPLATES = [
  {
    id: 'run',
    label: 'Run club',
    image: '/images/communities/running-department.jpg',
    category: 'running',
    title: 'Easy social run + coffee',
    startTime: '07:30',
    endTime: '09:00',
    paceOrLevel: 'All paces · No-drop',
    sweatTags: ['Coffee after'],
    capacity: '30',
  },
  {
    id: 'pilates',
    label: 'Mat Pilates',
    image: '/images/hero-2.jpg',
    category: 'pilates',
    title: 'Sunrise mat Pilates',
    startTime: '08:00',
    endTime: '09:00',
    paceOrLevel: 'All levels',
    sweatTags: ['BYO mat'],
    capacity: '20',
  },
  {
    id: 'racquet',
    label: 'Racquet mixer',
    image: '/images/community-bonds.jpg',
    category: 'racquet-sports',
    title: 'Social racquet mixer',
    startTime: '19:00',
    endTime: '21:00',
    paceOrLevel: 'Beginner – Intermediate',
    sweatTags: ['Rackets provided'],
    capacity: '12',
  },
  {
    id: 'plunge',
    label: 'Cold plunge',
    image: '/images/hero-3.jpg',
    category: 'social-fitness',
    title: 'Cold plunge & sauna social',
    startTime: '07:00',
    endTime: '08:30',
    paceOrLevel: 'All levels',
    sweatTags: ['Cold plunge', 'Water refill'],
    capacity: '16',
  },
  {
    id: 'sweat',
    label: 'Social sweat',
    image: '/images/connect-people.webp',
    category: 'social-fitness',
    title: 'Saturday social sweat',
    startTime: '08:00',
    endTime: '09:30',
    paceOrLevel: 'All levels',
    sweatTags: ['Coffee after'],
    capacity: '25',
  },
].map((template) => {
  const minutes = minutesAfterMidnight(template.endTime) - minutesAfterMidnight(template.startTime)
  const durationLabel =
    minutes >= 120 && minutes % 60 === 0 ? `${minutes / 60} hours` : `${minutes} min`
  return { ...template, durationLabel }
})

export function findHostSessionTemplate(id?: string) {
  if (typeof id !== 'string') return undefined
  const key = id.toLowerCase()
  return HOST_SESSION_TEMPLATES.find((template) => template.id === key)
}

export function getTemplateSessionDate(id?: string, now = new Date()): string {
  // Use UTC calendar arithmetic on the Singapore date, independent of the server's timezone.
  const date = new Date(toSGDateStr(now))
  const isSaturdaySession = findHostSessionTemplate(id)?.id === 'sweat'
  const daysAhead = isSaturdaySession ? 6 - date.getUTCDay() || 7 : 1
  date.setUTCDate(date.getUTCDate() + daysAhead)
  return date.toISOString().slice(0, 10)
}
