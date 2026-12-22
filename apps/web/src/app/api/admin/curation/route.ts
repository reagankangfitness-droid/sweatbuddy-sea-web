import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { isAdminRequestAuthorized } from '@/lib/admin-auth'
import { getCurationData, changeCuration, ReviewError } from '@/lib/curation'

const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
const denied = () => json({ error: 'Sign in to the admin workspace again.' }, 401)

export async function GET(request: NextRequest) {
  if (!(await isAdminRequestAuthorized(request))) return denied()
  try {
    return json(await getCurationData())
  } catch {
    return json({ error: 'The review queue could not be loaded. Try again.' }, 503)
  }
}

export async function PATCH(request: NextRequest) {
  if (!(await isAdminRequestAuthorized(request))) return denied()
  const body = await request.json().catch(() => null)
  try {
    const result = await changeCuration(body)
    if (result.action === 'APPROVED' || result.action === 'REOPENED') {
      revalidatePath('/this-week', 'page')
      revalidatePath('/this-week/[category]', 'page')
      revalidatePath('/map')
      revalidatePath('/')
    }
    return json(result)
  } catch (err) {
    if (err instanceof ReviewError) return json({ error: err.message }, err.status)
    return json({ error: 'Unable to save the decision. Refresh before trying again.' }, 503)
  }
}
