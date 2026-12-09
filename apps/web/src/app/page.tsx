import { getPublishedCommunities } from '@/lib/directory'
import { DirectoryExplorer } from '@/components/directory/DirectoryExplorer'

export const revalidate = 60

interface HomeSearchParams {
  q?: string
  category?: string
  region?: string
  when?: string
  beginner?: string
  solo?: string
  free?: string
  fit?: string
  price?: string
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<HomeSearchParams>
}) {
  const [communities, params] = await Promise.all([getPublishedCommunities(), searchParams])

  const initialBeginner = params.beginner === '1' || params.fit === 'beginner'
  const initialSolo = params.solo === '1' || params.fit === 'solo'
  const initialFree = params.free === '1' || params.price === 'free'

  return (
    <DirectoryExplorer
      communities={communities}
      initialQuery={params.q ?? ''}
      initialCategory={params.category ?? null}
      initialRegion={params.region ?? null}
      initialWhen={params.when ?? null}
      initialBeginner={initialBeginner}
      initialSolo={initialSolo}
      initialFree={initialFree}
    />
  )
}
