// Reads a public Telegram channel through its web preview (https://t.me/s/<channel>).
// No account or API key is involved. Works for broadcast channels only: groups and
// private chats have no preview and need the listener account or the bot instead.

export interface TelegramPost {
  channel: string
  messageId: number
  url: string // https://t.me/<channel>/<id>
  postedAt: string // ISO timestamp
  text: string
  photoUrls: string[]
  edited: boolean
}

const HANDLE_RE = /^[A-Za-z][A-Za-z0-9_]{3,31}$/
const RESERVED = new Set(['s', 'joinchat', 'addstickers', 'share', 'proxy', 'iv', 'c'])

/** "https://t.me/urbanmilers" -> "urbanmilers". Invite links (t.me/+abc, joinchat) return null. */
export function telegramHandleFromUrl(url: string | null | undefined): string | null {
  if (!url) return null
  const match = url.trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:t|telegram)\.me\/(?:s\/)?([^/?#]+)/i)
  if (!match) return null
  const handle = match[1]
  if (!HANDLE_RE.test(handle) || RESERVED.has(handle.toLowerCase())) return null
  return handle
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole
    }
    return ENTITIES[code.toLowerCase()] ?? whole
  })
}

function htmlToText(html: string): string {
  const withLinks = html
    .replace(/<br\s*\/?>/gi, '\n')
    // Keep link targets: "Sign up HERE" is useless without the URL behind it.
    .replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_whole, href: string, label: string) => {
      const text = label.replace(/<[^>]+>/g, '').trim()
      const target = decodeEntities(href)
      if (!text || text === target || /^https?:\/\/t\.me\/[^/]+$/i.test(target)) return text || target
      return `${text} (${target})`
    })
  return decodeEntities(withLinks.replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Parse the HTML of a t.me/s/<channel> page into posts, oldest first. Service notices are dropped. */
export function parseTelegramPreview(html: string): TelegramPost[] {
  const posts: TelegramPost[] = []
  for (const block of html.split('tgme_widget_message_wrap').slice(1)) {
    const head = block.match(/class="tgme_widget_message ([^"]*)"\s+data-post="([^"/]+)\/(\d+)"/)
    if (!head) continue
    if (head[1].includes('service_message')) continue // "X pinned a photo", joins, etc.
    const posted = block.match(/<time datetime="([^"]+)" class="time"/) ?? block.match(/<time datetime="([^"]+)"/)
    if (!posted || Number.isNaN(Date.parse(posted[1]))) continue

    // The reply preview uses js-message_reply_text; only js-message_text is the post itself.
    const body = block.match(/class="tgme_widget_message_text js-message_text"[^>]*>([\s\S]*?)<\/div>/)
    const photoUrls = [...block.matchAll(/tgme_widget_message_photo_wrap[^>]*background-image:url\('([^']+)'\)/g)].map(
      (m) => m[1],
    )
    const channel = head[2]
    const messageId = Number(head[3])
    posts.push({
      channel,
      messageId,
      url: `https://t.me/${channel}/${messageId}`,
      postedAt: new Date(posted[1]).toISOString(),
      text: body ? htmlToText(body[1]) : '',
      photoUrls,
      edited: /tgme_widget_message_meta">\s*edited/.test(block),
    })
  }
  return posts.sort((a, b) => a.messageId - b.messageId)
}

export async function fetchTelegramChannel(handle: string): Promise<TelegramPost[]> {
  const response = await fetch(`https://t.me/s/${handle}`, {
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; event-listing-reader)', accept: 'text/html' },
    redirect: 'follow',
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok) throw new Error(`Telegram preview for ${handle} returned ${response.status}`)
  return parseTelegramPreview(await response.text())
}
