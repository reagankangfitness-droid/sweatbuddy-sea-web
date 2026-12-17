import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PassportStampArt } from '../PassportStampArt'

const startsAt = '2026-11-30T16:30:00.000Z'

describe('PassportStampArt', () => {
  it.each([
    ['running', 'Sunday shakeout', 'SUNDAY RUN'],
    ['running', 'Sunday 5 km', 'SUNDAY 5K'],
    ['running', 'Sunday 2.5 km', 'SUNDAY RUN'],
    ['racquet-sports', 'Social padel', 'PADEL'],
    ['pilates', 'Rooftop Pilates', 'PILATES'],
    ['running', 'Around the bay', 'BAY RUN'],
    ['pilates', 'Sunrise Pilates', 'SUNRISE'],
    ['running', 'Sunset 5K', 'SUNSET 5K'],
    ['running', 'Track night', 'TRACK NIGHT'],
    ['running', 'East Coast easy run', 'EAST COAST'],
    ['social-fitness', 'Cold plunge & sauna social', 'PLUNGE'],
    ['social-fitness', 'Sunset HIIT in the park', 'HIIT'],
    ['yoga', 'Wind down', 'YOGA'],
    ['other', '<script>Private club</script>', 'TOGETHER'],
  ])('prints a compact legend and Singapore date for %s / %s', (category, title, label) => {
    const node = document.createElement('div')
    node.innerHTML = renderToStaticMarkup(
      <PassportStampArt category={category} title={title} startsAt={startsAt} className="stamp" />,
    )
    expect(node.querySelector('svg.stamp')?.getAttribute('aria-hidden')).toBe('true')
    expect(node.querySelector('script')).toBeNull()
    expect(Array.from(node.querySelectorAll('text'), (t) => t.textContent)).toEqual([
      label,
      '01 DEC',
    ])
  })

  it('gives identical stamps independent curved text paths when rendered together', () => {
    const stamp = <PassportStampArt category="running" title="Sunday run" startsAt={startsAt} />
    const node = document.createElement('div')
    node.innerHTML = renderToStaticMarkup(
      <>
        {stamp}
        {stamp}
      </>,
    )
    const ids = Array.from(node.querySelectorAll('path[id]'), (p) => p.id)
    expect(new Set(ids).size).toBe(2)
    expect(Array.from(node.querySelectorAll('textPath'), (t) => t.getAttribute('href'))).toEqual(
      ids.map((id) => '#' + id),
    )
  })
})
