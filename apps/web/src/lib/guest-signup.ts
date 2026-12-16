import { email } from 'zod/mini'

interface GuestSignupFields {
  name: string
  email: string
  phone: string
  groupRequired: boolean
  selectedGroup: string
  requireEmergencyContact: boolean
  emergencyContactName: string
  emergencyContactPhone: string
  waiverAccepted: boolean
  waiverSignedName: string
}

const emailAddress = email()

/** Check the fields sent to the RSVP endpoint. Only the server can confirm live availability. */
export function validateGuestSignup(
  fields: GuestSignupFields,
): { field: string; message: string } | null {
  if (fields.groupRequired) {
    const group = fields.selectedGroup.trim()
    if (!group || group.length > 80) {
      return { field: 'guest-group', message: 'Choose a group for this session.' }
    }
  }

  const name = fields.name.trim()
  if (!name) return { field: 'guest-name', message: 'Enter your full name.' }
  if (name.length < 2 || name.length > 160) {
    return { field: 'guest-name', message: 'Use at least 2 characters for your full name.' }
  }
  const address = fields.email.trim()
  if (address.length > 255 || !emailAddress.safeParse(address).success) {
    return { field: 'guest-email', message: 'Enter a valid email address.' }
  }
  const phone = fields.phone.trim()
  if (!phone) return { field: 'guest-phone', message: 'Enter your mobile number.' }
  if (phone.length < 6 || phone.length > 40) {
    return { field: 'guest-phone', message: 'Include at least 6 characters in your mobile number.' }
  }

  if (fields.requireEmergencyContact) {
    const contact = fields.emergencyContactName.trim()
    if (contact.length < 2 || contact.length > 160) {
      return {
        field: 'guest-emergency-name',
        message: 'Enter your emergency contact’s full name.',
      }
    }
    const contactPhone = fields.emergencyContactPhone.trim()
    if (contactPhone.length < 6 || contactPhone.length > 40) {
      return {
        field: 'guest-emergency-phone',
        message: 'Enter a valid number for your emergency contact.',
      }
    }
  }

  if (!fields.waiverAccepted) {
    return { field: 'guest-waiver', message: 'Accept the liability waiver to continue.' }
  }
  // The endpoint uses the guest's name if no separate signature is supplied.
  if (fields.waiverSignedName.trim().length > 160) {
    return { field: 'guest-signature', message: 'Keep the signature to 160 characters or fewer.' }
  }
  return null
}
