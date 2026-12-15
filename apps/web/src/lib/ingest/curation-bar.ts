// The curation bar for organisers that are not listed communities, as agreed on 2026-12-15
// (see docs/curation-bar.md). Listed communities were let in by the admin and are not judged here.
//
// The tie-breaker behind every rule: a stranger can show up alone and be welcomed, and the
// activity itself is the point.

export interface BarInput {
  title: string
  hostName: string | null
  /** "Free", "From S$5", or null when the platform does not say. */
  priceText: string | null
}

export type BarVerdict =
  | { ok: true; /** Needs a look even from an otherwise fine host. */ caution?: string }
  | { ok: false; rule: string }

// 1. Commercial gyms and studios: sales funnels, not crews. Also anything members-only (rule 7).
const GYM_RE =
  /\b(virgin active|anytime fitness|fitness first|pure fitness|pure yoga|f45|barry'?s|orangetheory|gymmboxx|members?[- ]only|try day|trial (?:day|class|session)|free trial|open house)\b/i

// 2. Paid classes from a class seller.
const CLASS_TITLE_RE = /\b(class|classes|lessons?|clinic|course|coaching)\b/i
const CLASS_HOST_RE = /\b(classes|academy|coaching|school|lessons|training company)\b/i

// 4. Dating or networking framed as sport.
const DATING_NETWORKING_RE =
  /\b(singles?|speed dating|dating|networking|business|investment|investors?|entrepreneurs?|professionals)\b/i

// 5. Activities outside the four categories that keyword matching lets through by accident
//    ("table tennis" contains "tennis", "Free Runner" contains "runner").
const OUTSIDE_RE = /\b(table tennis|ping pong|pong|parkour|free\s?runn\w*)\b/i

// 3. Brand-run events: in only if free and open, and always worth a look.
const BRAND_RE =
  /\b(lululemon|hoka|asics|nike|adidas|new balance|puma|under armour|salomon|garmin|on running|brooks|saucony|oakley|decathlon|shake shack)\b/i

export function curationBar(event: BarInput): BarVerdict {
  const both = `${event.title} ${event.hostName ?? ''}`
  if (GYM_RE.test(both)) return { ok: false, rule: 'commercial gym, studio or members-only session' }
  if (CLASS_TITLE_RE.test(event.title) || CLASS_HOST_RE.test(event.hostName ?? '')) {
    return { ok: false, rule: 'paid class from a class seller' }
  }
  if (DATING_NETWORKING_RE.test(both)) return { ok: false, rule: 'dating or networking framed as sport' }
  if (OUTSIDE_RE.test(both)) return { ok: false, rule: 'activity outside the four categories' }
  if (BRAND_RE.test(both)) {
    if (event.priceText && !/^free$/i.test(event.priceText.trim())) return { ok: false, rule: 'brand-run event that is not free' }
    return { ok: true, caution: 'Brand event: list only if it is free and open to anyone.' }
  }
  return { ok: true }
}

/** How an organiser is keyed in the host rules table. */
export function hostRuleKey(hostName: string): string {
  return hostName.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 200)
}
