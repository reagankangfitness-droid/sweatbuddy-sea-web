import { describe, expect, it } from 'vitest'
import {
  findHostSessionTemplate,
  getTemplateSessionDate,
  HOST_SESSION_TEMPLATES,
} from '@/lib/host-session-templates'

describe('host session templates', () => {
  it('matches each card to the session duration and capacity in the editor', () => {
    expect(
      HOST_SESSION_TEMPLATES.map(({ id, durationLabel, capacity }) => [
        id,
        durationLabel,
        capacity,
      ]),
    ).toEqual([
      ['run', '90 min', '30'],
      ['pilates', '60 min', '20'],
      ['racquet', '2 hours', '12'],
      ['plunge', '90 min', '16'],
      ['sweat', '90 min', '25'],
    ])
    for (const template of HOST_SESSION_TEMPLATES) {
      expect(findHostSessionTemplate(template.id.toUpperCase())).toBe(template)
    }
  })

  it('does not select a preset for missing or unknown links', () => {
    expect(findHostSessionTemplate()).toBeUndefined()
    expect(findHostSessionTemplate('other')).toBeUndefined()
    expect(findHostSessionTemplate('constructor')).toBeUndefined()
  })

  it('rolls Saturday social sweat forward by a week at Singapore midnight on Friday', () => {
    const friday = new Date('2026-12-18T15:59:59.999Z')
    const saturday = new Date('2026-12-18T16:00:00.000Z')
    expect(getTemplateSessionDate('sweat', friday)).toBe('2026-12-19')
    expect(getTemplateSessionDate('SWEAT', saturday)).toBe('2026-12-26')
  })

  it('uses the next Saturday across year boundaries and tomorrow for other sessions', () => {
    const now = new Date('2026-12-31T09:00:00+08:00')
    expect(getTemplateSessionDate('sweat', now)).toBe('2027-01-02')
    for (const id of ['run', 'pilates', 'racquet', 'plunge', 'other', undefined]) {
      expect(getTemplateSessionDate(id, now)).toBe('2027-01-01')
    }
    expect(now.toISOString()).toBe('2026-12-31T01:00:00.000Z')
  })
})
