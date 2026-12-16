import { discoveryPath, parseDiscovery } from './explore-directory'

// Only carry the original directory view. Never carry account, ticket or checkout fields.
export function clubDirectoryPath(previous: string | null) {
  if (previous === '/saved' || previous === '/saved?view=upcoming') return previous
  if (previous === '/map' || previous?.startsWith('/map?')) {
    return discoveryPath(parseDiscovery(previous.slice(4)))
  }
  return ''
}

function clubPath(slug: string, directory: string) {
  const path = '/communities/' + encodeURIComponent(slug)
  return directory ? path + '?back=' + encodeURIComponent(directory) : path
}

export function clubSessionPath(eventSlug: string, clubSlug: string, directory: string) {
  const back = clubPath(clubSlug, clubDirectoryPath(directory))
  return '/e/' + encodeURIComponent(eventSlug) + '?from=club&back=' + encodeURIComponent(back)
}

export function sessionClubReturn(approvedSlug: string | null, back: unknown) {
  if (!approvedSlug || typeof back !== 'string') return null
  const path = clubPath(approvedSlug, '')
  if (back === path) return path
  if (!back.startsWith(path + '?')) return null
  const params = new URLSearchParams(back.slice(path.length + 1))
  return clubPath(approvedSlug, clubDirectoryPath(params.get('back')))
}
