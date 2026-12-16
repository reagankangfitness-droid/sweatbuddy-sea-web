import { describe, expect, it } from 'vitest'
import { validateGuestSignup } from '@/lib/guest-signup'

const guest = {
  name: 'Ari Tan',
  email: 'ari+run@example.org',
  phone: '+65 9123 4567',
  groupRequired: false,
  selectedGroup: '',
  requireEmergencyContact: false,
  emergencyContactName: '',
  emergencyContactPhone: '',
  waiverAccepted: true,
  waiverSignedName: '',
}
function check(values: Partial<typeof guest>) {
  return validateGuestSignup({ ...guest, ...values })?.field
}

describe('guest sign-up', () => {
  it('accepts a basic RSVP with an explicit waiver and no extra fields', () => {
    expect(validateGuestSignup(guest)).toBeNull()
    expect(
      check({ name: ' Li ', email: ' ARI+run@example.org ', phone: ' 123456 ' }),
    ).toBeUndefined()
  })

  it('returns the first invalid contact field after trimming', () => {
    expect(check({ name: ' A ', email: '', phone: '' })).toBe('guest-name')
    expect(check({ name: 'a'.repeat(161) })).toBe('guest-name')
    expect(check({ email: 'ari@example', phone: '' })).toBe('guest-email')
    expect(check({ email: 'a'.repeat(244) + '@example.org' })).toBe('guest-email')
    expect(check({ phone: ' 12345 ' })).toBe('guest-phone')
    expect(check({ phone: '1'.repeat(41) })).toBe('guest-phone')
    expect(check({ name: 'a'.repeat(160), phone: '1'.repeat(40) })).toBeUndefined()
  })

  it('requires a selection for grouped sessions only', () => {
    expect(check({ groupRequired: true, selectedGroup: '  ' })).toBe('guest-group')
    expect(check({ groupRequired: true, selectedGroup: 'A'.repeat(81) })).toBe('guest-group')
    expect(check({ groupRequired: true, selectedGroup: 'Easy 5K' })).toBeUndefined()
  })

  it('requires both emergency fields when requested by the host', () => {
    const contact = { requireEmergencyContact: true, emergencyContactName: 'Li' }
    expect(check({ requireEmergencyContact: true })).toBe('guest-emergency-name')
    expect(check({ ...contact, emergencyContactName: ' L ' })).toBe('guest-emergency-name')
    expect(check({ ...contact, emergencyContactName: 'L'.repeat(161) })).toBe(
      'guest-emergency-name',
    )
    expect(check({ ...contact, emergencyContactPhone: ' 12345 ' })).toBe('guest-emergency-phone')
    expect(check({ ...contact, emergencyContactPhone: '1'.repeat(41) })).toBe(
      'guest-emergency-phone',
    )
    expect(check({ ...contact, emergencyContactPhone: '+65 9876 5432' })).toBeUndefined()
  })

  it('always requires consent and respects the server’s optional signature limit', () => {
    expect(check({ waiverAccepted: false, waiverSignedName: guest.name })).toBe('guest-waiver')
    expect(check({ waiverSignedName: '   ' })).toBeUndefined()
    expect(check({ waiverSignedName: 'a'.repeat(160) })).toBeUndefined()
    expect(check({ waiverSignedName: 'a'.repeat(161) })).toBe('guest-signature')
  })
})
