import { count, duration as formatDuration, monthLabel } from './passport-format'
import { EVENT_TIMEZONE } from '@/lib/event-dates'

const CARD_DOMAIN = 'sweatbuddies.co'

/** Only these aggregate values may be drawn or passed to the device's share sheet. */
export type ShareTotals = {
  role: 'attended' | 'hosted'
  month: string
  minutes: number
  sessions: number
  clubs: number
  people: number
}

export function shareCopy({ role, month, minutes, sessions, clubs, people }: ShareTotals) {
  const dateMark = new Date(month + '-01T00:00:00Z')
    .toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: EVENT_TIMEZONE })
    .toUpperCase()
  const duration = formatDuration(minutes)
  const hosted = role === 'hosted'
  const label = hosted
    ? 'Estimated time hosting ' + count(sessions, 'session')
    : 'Estimated time together'
  const message = hosted
    ? people === 1
      ? 'I welcomed 1 guest.'
      : 'I brought ' + count(people, 'person', 'people') + ' together.'
    : 'I joined ' + count(sessions, 'session') + ' with ' + count(clubs, 'club') + '.'
  const period = monthLabel(month)
  return {
    label,
    message,
    duration,
    period,
    dateMark,
    description: `SweatBuddies IRL Passport · ${period}. ${label} · ${duration}. ${message} ${CARD_DOMAIN}`,
  }
}

function drawSeal(ctx: CanvasRenderingContext2D, font: string, date: string) {
  ctx.save()
  ctx.translate(307, 53)
  ctx.rotate(0.24)
  ctx.strokeStyle = ctx.fillStyle = '#185239'
  ctx.textAlign = 'center'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  for (const r of [35, 32.5, 13]) {
    ctx.moveTo(r, 0)
    ctx.arc(0, 0, r, 0, 2 * Math.PI)
  }
  ctx.moveTo(5, 0)
  ctx.ellipse(0, 0, 5, 13, 0, 0, 2 * Math.PI)
  for (const y of [-6, 0, 6]) {
    ctx.moveTo(-12, y)
    ctx.lineTo(12, y)
  }
  ctx.moveTo(-20, 16)
  ctx.lineTo(20, 16)
  ctx.stroke()
  ctx.font = '750 8px ' + font
  const letters = 'SWEATBUDDIES'
  for (let i = 0; i < letters.length; i++) {
    ctx.save()
    ctx.rotate((i - (letters.length - 1) / 2) * 0.245)
    ctx.fillText(letters[i], 0, -21)
    ctx.restore()
  }
  ctx.fillText('★', -25, 5)
  ctx.fillText('★', 25, 5)
  ctx.font = 'bold 10px monospace'
  ctx.fillText(date, 0, 25)
  ctx.restore()
}

/** Paint locally so neither a photo nor a public link is needed to share a month. */
export async function renderShareCard(copy: ReturnType<typeof shareCopy>): Promise<Blob> {
  await document.fonts?.ready
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 756
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  const family = getComputedStyle(document.body).fontFamily || 'Arial, sans-serif'
  ctx.scale(3, 3)
  ctx.fillStyle = '#F4EB7A'
  ctx.fillRect(0, 0, 360, 252)
  ctx.strokeStyle = 'rgba(131, 88, 25, 0.09)'
  ctx.lineWidth = 0.9
  ctx.beginPath()
  for (let radius = 65; radius < 550; radius += 7) {
    ctx.moveTo(425 + radius, 35)
    ctx.ellipse(425, 35, radius, radius * 0.72, 0, 0, Math.PI * 2)
  }
  ctx.stroke()
  drawSeal(ctx, family, copy.dateMark)

  ctx.fillStyle = '#131510'
  ctx.letterSpacing = '-1.25px'
  ctx.font = '600 22px ' + family
  ctx.fillText('sweat', 18, 37)
  const split = 18 + ctx.measureText('sweat').width
  ctx.font = 'italic 400 22px ' + family
  ctx.fillText('buddies', split, 37)

  let x = 17
  const scale = copy.duration.length > 7 ? 0.82 : 1
  for (const unit of copy.duration.split(' ')) {
    ctx.font = '580 ' + 62 * scale + 'px ' + family
    ctx.letterSpacing = '-4px'
    const value = unit.slice(0, -1)
    ctx.fillText(value, x, 117)
    x += ctx.measureText(value).width + 1
    ctx.font = '470 ' + 48 * scale + 'px ' + family
    ctx.letterSpacing = '-2.6px'
    ctx.fillText(unit.slice(-1), x, 117)
    x += ctx.measureText(unit.slice(-1)).width + 8
  }
  ctx.font = '580 20px ' + family
  ctx.letterSpacing = '-0.8px'
  ctx.fillText(copy.label, 18, 148, 324)
  ctx.font = '450 15px ' + family
  ctx.letterSpacing = '-0.3px'
  ctx.fillText(copy.message, 18, 174, 324)

  ctx.strokeStyle = 'rgba(35,35,26,0.48)'
  ctx.setLineDash([3, 3])
  ctx.beginPath()
  ctx.moveTo(18, 199)
  ctx.lineTo(342, 199)
  ctx.stroke()
  ctx.font = '500 12px ' + family
  ctx.fillText('IRL Passport · ' + copy.period, 18, 230, 200)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#185239'
  ctx.font = '600 13px ' + family
  ctx.fillText(CARD_DOMAIN, 342, 230, 112)
  return new Promise((resolve, reject) => {
    canvas.toBlob((png) => (png ? resolve(png) : reject(new Error('PNG unavailable'))), 'image/png')
  })
}
