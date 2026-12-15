import type { Metadata } from 'next'
import { ThisWeekView } from '@/components/directory/ThisWeekView'

// No per-request input: rendered once per window and served from the edge cache.
// Category views live at /this-week/[category].
export const revalidate = 900

export const metadata: Metadata = {
  title: 'This Week',
  description:
    'Free and social run clubs, racquet socials, and outdoor workouts happening over the next 7 days.',
  alternates: {
    canonical: '/this-week',
  },
}

export default function ThisWeekPage() {
  return <ThisWeekView />
}
