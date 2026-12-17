import { useId } from 'react'
import { toSGDateStr } from '@/lib/event-dates'
import { normalizeCategorySlug } from '@/lib/directory-constants'

const ink = {
  green: '#11694e',
  red: '#bf4227',
  blue: '#2b55ae',
  purple: '#76419e',
  brown: '#985218',
}

const illustrations = {
  shoe: (
    <path d="M34 59l4-15 6 1c2 6 10 4 14-1l15 11 10 3q6 2 5 8H37q-5-1-3-7ZM34 60q12-1 23 2h30M56 52l5-5m1 9 5-5m-31 2 13 7M23 57h6m-3-6h5m-6 12h3" />
  ),
  racquet: (
    <>
      <g transform="rotate(38 57 55)">
        <ellipse cx="54" cy="50" rx="14" ry="17" />
        <path d="M51 67v12h6V67m-8-1 2 4h6l2-4M48 44h.2m6 0h.2m6 0h.2m-12 6h.2m6 0h.2m6 0h.2m-12 6h.2m6 0h.2m6 0h.2" />
      </g>
      <circle cx="78" cy="66" r="6" />
      <path d="M80 61q-6 3-6 8" />
    </>
  ),
  lotus: (
    <path d="M60 71q-16-18 0-36 16 18 0 36Zm0 0q-23 0-26-26 11 1 18 10m8 16q23 0 26-26-11 1-18 10M29 58q-4-2-7-2 10 21 38 15 28 6 38-15-3 0-7 2" />
  ),
  sunrise: (
    <path d="M28 58h64M42 58a18 18 0 1 1 36 0M60 34v-6M34 37l5 4m47-4-5 4M23 49l9 1m65-1-9 1M35 65c8-6 17 6 25 0s17 6 25 0M43 72c6-4 11 4 17 0s11 4 17 0" />
  ),
  bay: (
    <path d="M26 68h68m-57-4 4-21h9l2 21m4 0 1-21h8l1 21m4 0 2-21h8l4 21M31 39c18 2 45 1 59-2l-5 7H39ZM22 66V54h9v7m57 3V52h7v12M32 74c7-4 13 4 20 0s13 4 20 0 12 4 18 0" />
  ),
  track: (
    <g transform="skewX(-15) translate(15 0)">
      <rect x="27" y="37" width="66" height="39" rx="19.5" />
      <rect x="34" y="44" width="52" height="25" rx="12.5" />
      <rect x="41" y="51" width="38" height="11" rx="5.5" />
      <path d="M63 37v14m6 11v14" />
    </g>
  ),
  strength: (
    <g transform="rotate(-15 60 57)">
      <rect x="32" y="43" width="10" height="28" rx="3" />
      <rect x="78" y="43" width="10" height="28" rx="3" />
      <path d="M32 50h-5v14h5m56-14h5v14h-5M42 53h36m-36 8h36" />
    </g>
  ),
  globe: (
    <>
      <circle cx="60" cy="56" r="20" />
      <ellipse cx="60" cy="56" rx="9" ry="20" />
      <path d="M40 56h40M43 45q17 7 34 0M43 67q17-7 34 0" />
    </>
  ),
}

type Design = {
  illustration: keyof typeof illustrations
  label: string
  color: keyof typeof ink
  frame: 'round' | 'box' | 'shield'
  tilt: number
}

// Keep the printed legend compact and use the full session title on the button and in the recap.
function designFor(category: string, title: string, day: number): Design {
  const text = (title + ' ' + category).replace(/[-_]/g, ' ').toLowerCase()
  const sport = normalizeCategorySlug(category || 'social-fitness')
  if (/\bsunrise\b/.test(text))
    return { illustration: 'sunrise', label: 'SUNRISE', color: 'brown', frame: 'round', tilt: 10 }
  const racquet = text.match(/\b(padel|tennis|badminton|pickleball|squash)\b/)?.[1]
  if (sport === 'racquet-sports' || racquet)
    return {
      illustration: 'racquet',
      label: racquet?.toUpperCase() ?? 'RACQUET',
      color: 'red',
      frame: 'box',
      tilt: 7,
    }
  if (/\byoga\b/.test(text))
    return { illustration: 'lotus', label: 'YOGA', color: 'purple', frame: 'round', tilt: 8 }
  if (sport === 'pilates' || /\bpilates\b/.test(text))
    return {
      illustration: 'lotus',
      label: /\bmobility\b/.test(text) ? 'MOBILITY' : 'PILATES',
      color: 'blue',
      frame: 'shield',
      tilt: -7,
    }
  if (sport === 'running' || /\b(run|track|shakeout|jog)\b/.test(text)) {
    const fiveK = /(?:^|[^\w.,])5\s*km?\b/.test(text)
    if (/\btrack\b/.test(text))
      return {
        illustration: 'track',
        label: /\bnight\b/.test(text) ? 'TRACK NIGHT' : 'TRACK',
        color: 'red',
        frame: 'box',
        tilt: 6,
      }
    if (/\bsunset\b/.test(text))
      return {
        illustration: 'bay',
        label: fiveK ? 'SUNSET 5K' : 'SUNSET RUN',
        color: 'blue',
        frame: 'round',
        tilt: -11,
      }
    if (/\bbay\b/.test(text))
      return { illustration: 'bay', label: 'BAY RUN', color: 'purple', frame: 'box', tilt: -5 }
    if (/\beast coast\b/.test(text))
      return {
        illustration: 'shoe',
        label: 'EAST COAST',
        color: 'green',
        frame: 'shield',
        tilt: -7,
      }
    if (/\bsunday\b/.test(text))
      return {
        illustration: 'shoe',
        label: fiveK ? 'SUNDAY 5K' : 'SUNDAY RUN',
        color: 'green',
        frame: 'round',
        tilt: -10,
      }
    return {
      illustration: 'shoe',
      label: fiveK ? '5K RUN' : 'RUNNING',
      color: 'green',
      frame: day % 2 ? 'round' : 'shield',
      tilt: day % 2 ? 9 : -7,
    }
  }
  if (/\b(ice bath|cold plunge)\b/.test(text))
    return { illustration: 'sunrise', label: 'PLUNGE', color: 'blue', frame: 'round', tilt: -9 }
  const workout = text.match(/\b(hiit|hyrox|gym|strength|bootcamp)\b/)?.[1]
  if (workout)
    return {
      illustration: 'strength',
      label: workout.toUpperCase(),
      color: 'red',
      frame: 'box',
      tilt: -6,
    }
  const activity = text.match(/\b(swimming|cycling|hiking|dance|walking|social)\b/)?.[1]
  return {
    illustration: 'globe',
    label: activity?.toUpperCase() ?? 'TOGETHER',
    color: day % 2 ? 'purple' : 'green',
    frame: 'round',
    tilt: day % 2 ? 8 : -9,
  }
}

function Stars({ x, y }: { x: number; y: number }) {
  return [x, 120 - x].map((dx) => (
    <path
      key={dx}
      transform={'translate(' + dx + ' ' + y + ')'}
      d="M0-5 1.4-1.5 5-1.2 2 1.3 3.2 5 0 3-3.2 5-2 1.3-5-1.2-1.4-1.5Z"
    />
  ))
}

function StampFrame({ frame, label, date }: Pick<Design, 'frame' | 'label'> & { date: string }) {
  const curve = useId()
  const dateProps = {
    x: 60,
    fontFamily: 'ui-monospace, Menlo, monospace',
    fontWeight: 750,
    letterSpacing: 0.1,
  }
  if (frame === 'round') {
    return (
      <>
        <g fill="none" stroke="currentColor" strokeWidth="1.25">
          <circle cx="60" cy="60" r="55" strokeWidth="2.4" />
          <circle cx="60" cy="60" r="51.4" />
          <path d="M23 79h74M33 98h54M53 103h14" />
        </g>
        <path id={curve} d="M21 63a39 39 0 0 1 78 0" fill="none" />
        <text fontSize={label.length > 10 ? 12.5 : 14.2} letterSpacing="1">
          <textPath href={'#' + curve} startOffset="50%">
            {label}
          </textPath>
        </text>
        <Stars x={17} y={62} />
        <text {...dateProps} y="93.6" fontSize="15">
          {date}
        </text>
      </>
    )
  }
  if (frame === 'box') {
    return (
      <>
        <g fill="none" stroke="currentColor" strokeWidth="1.25">
          <rect x="4" y="11" width="112" height="98" rx="14" strokeWidth="2.4" />
          <rect x="8" y="15" width="104" height="90" rx="10" />
          <path d="M8 35h104M8 81h104" />
        </g>
        <text x="60" y="30" fontSize={label.length > 8 ? 12.4 : 14.2} letterSpacing=".8">
          {label}
        </text>
        <Stars x={19} y={58} />
        <text {...dateProps} y="98" fontSize="16.3">
          {date}
        </text>
      </>
    )
  }
  return (
    <>
      <g fill="none" stroke="currentColor" strokeWidth="1.25">
        <path d="M60 4 106 20l9 37-9 39-46 20-46-20-9-39 9-37Z" strokeWidth="2.4" />
        <path d="M60 9 102 23l8 34-8 36-42 18-42-18-8-36 8-34Z" />
        <path d="M23 79h74M47 99h26" />
      </g>
      <text x="60" y="32" fontSize={label.length >= 10 ? 12.2 : 14.1} letterSpacing=".6">
        {label}
      </text>
      <Stars x={22} y={43} />
      <text {...dateProps} y="94" fontSize="15">
        {date}
      </text>
    </>
  )
}

const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

type StampArtProps = { category: string; title: string; startsAt: string; className?: string }

export function PassportStampArt({ category, title, startsAt, className }: StampArtProps) {
  const [, month, day] = toSGDateStr(new Date(startsAt)).split('-')
  const { illustration, label, color, frame, tilt } = designFor(category, title, Number(day))
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="100%"
      viewBox="0 0 120 120"
      className={className}
      color={ink[color]}
      fill="currentColor"
      textAnchor="middle"
      fontWeight="780"
      opacity="0.95"
      overflow="visible"
    >
      <g transform={'rotate(' + tilt + ' 60 60)'}>
        <StampFrame frame={frame} label={label} date={day + ' ' + months[Number(month) - 1]} />
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="3.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          transform={frame === 'round' ? 'translate(0 1)' : 'translate(0 2)'}
        >
          {illustrations[illustration]}
        </g>
      </g>
    </svg>
  )
}
