import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ThisWeekView } from '@/components/directory/ThisWeekView'
import { DIRECTORY_CATEGORIES, getCategoryLabel } from '@/lib/directory-constants'

export const revalidate = 900
// Only the known categories exist; each is prerendered and cached.
export const dynamicParams = false

export function generateStaticParams() {
  return DIRECTORY_CATEGORIES.map((c) => ({ category: c.slug }))
}

interface PageProps {
  params: Promise<{ category: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { category } = await params
  const label = getCategoryLabel(category)
  return {
    title: `${label} This Week`,
    description: `${label} sessions happening over the next 7 days.`,
    alternates: { canonical: `/this-week/${category}` },
  }
}

export default async function ThisWeekCategoryPage({ params }: PageProps) {
  const { category } = await params
  if (!DIRECTORY_CATEGORIES.some((c) => c.slug === category)) notFound()
  return <ThisWeekView category={category} />
}
