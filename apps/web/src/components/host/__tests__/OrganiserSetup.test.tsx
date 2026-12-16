import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OrganiserSetup } from '../setup/OrganiserSetup'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const host = {
  name: 'Alex Tan',
  email: 'alex@example.invalid',
  handle: 'alex',
  clubName: '',
  homeArea: '',
  bio: '',
}
const club = {
  slug: 'striders',
  name: 'Sunday Striders',
  category: 'running',
  usualArea: 'Marina Bay',
  cover: null,
  description: 'Easy miles, then coffee.',
}
const request = vi.fn()
let root: Root
let node: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', request.mockReset())
  vi.stubGlobal('scrollTo', vi.fn())
  node = document.createElement('div')
  document.body.appendChild(node)
  root = createRoot(node)
})
afterEach(async () => {
  await act(async () => root.unmount())
  node.remove()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

async function render(props: Partial<ComponentProps<typeof OrganiserSetup>> = {}) {
  await act(async () =>
    root.render(
      <OrganiserSetup
        host={host}
        club={club}
        initialStatus="none"
        requestedStep="club"
        options={[]}
        missingClub={false}
        {...props}
      />,
    ),
  )
}
function input(label: string) {
  const control = [...node.querySelectorAll('label')].find((el) =>
    el.textContent?.includes(label),
  )?.control
  expect(control, label).toBeDefined()
  return control as HTMLInputElement | HTMLTextAreaElement
}
async function fill(label: string, value: string) {
  const field = input(label)
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function click(label: string) {
  const control = [...node.querySelectorAll('button')].find(
    (el) => el.textContent?.trim() === label,
  )
  expect(control, label).toBeDefined()
  await act(async () => control!.click())
}
const editor = () => node.querySelector('a[href^="/host/new?"]')?.getAttribute('href')

describe('organiser setup', () => {
  it('retains failed proof, sends the retry for review, then saves only public profile fields', async () => {
    await render()
    await fill('Club handle', '@striders')
    await fill('Note for the reviewer', 'I run the Sunday sessions.')
    request
      .mockResolvedValueOnce(Response.json({ error: 'Try again' }, { status: 500 }))
      .mockResolvedValueOnce(Response.json({ ok: true, status: 'pending_review' }))
      .mockResolvedValueOnce(Response.json({ ok: true }))
    await click('Submit claim')
    expect(node.querySelector('[role=alert]')?.textContent).toBe('Try again')
    expect(input('Club handle').value).toBe('@striders')
    await click('Submit claim')
    expect(request.mock.calls[1][0]).toBe('/api/directory/claim')
    expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
      communitySlug: 'striders',
      organizerName: 'Alex Tan',
      organizerEmail: host.email,
      proofHandle: '@striders',
      note: 'I run the Sunday sessions.',
    })
    expect(node.textContent).toContain('Claim in review')
    expect(input('Club name').value).toBe(club.name)
    expect(input('What can guests expect?').value).toBe(club.description)
    await fill('Usual area', 'East Coast')
    await click('Save profile and continue')
    expect(request.mock.calls[2][0]).toBe('/api/account/me')
    expect(request.mock.calls[2][1].method).toBe('PATCH')
    expect(JSON.parse(request.mock.calls[2][1].body)).toEqual({
      name: 'Alex Tan',
      clubName: club.name,
      homeArea: 'East Coast',
      bio: club.description,
    })
    expect(node.textContent).toContain('standalone')
    expect(editor()).toBe('/host/new?setup=1&club=striders&vibe=run')
    await click('Profile')
    expect(input('Usual area').value).toBe('East Coast')
    await click('Club')
    expect(node.textContent).toContain('checking your claim')
    expect(node.textContent).not.toContain('Submit claim')
    expect(request).toHaveBeenCalledTimes(3)
  })

  it('returns a signed-out claimant to the same club and keeps the proof out of the sign-in request', async () => {
    await render({ host: null })
    await fill('Your name', host.name)
    await fill('Organiser email', host.email)
    await fill('Club handle', '@striders')
    request.mockResolvedValue(Response.json({ ok: true }))
    await click('Submit claim')
    expect(node.textContent).toContain('Claim received')
    expect(input('Organiser email').value).toBe(host.email)
    await click('Send sign-in link')
    expect(request.mock.calls[1][0]).toBe('/api/host/auth/request')
    expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
      email: host.email,
      next: '/host/setup?club=striders&step=profile',
    })
  })

  it.each(['none', 'declined'] as const)(
    'does not skip a %s claim via a step query',
    async (initialStatus) => {
      await render({ initialStatus, requestedStep: 'session' })
      expect(editor()).toBeUndefined()
      expect(node.textContent).toContain('Submit claim')
      if (initialStatus === 'declined') expect(node.textContent).toContain('last request')
    },
  )

  it('uses the requested template for an approved host, including a blank start', async () => {
    await render({
      initialStatus: 'approved',
      requestedStep: 'session',
      initialTemplate: 'pilates',
    })
    expect(node.textContent).toContain('Club linked')
    expect(editor()).toContain('vibe=pilates')
    await act(async () => node.querySelector<HTMLInputElement>('input[value=""]')!.click())
    expect(editor()).toBe('/host/new?setup=1&club=striders')
    expect(request).not.toHaveBeenCalled()
  })

  it('offers an independent path and filters directory names by multiple words', async () => {
    await render({ club: null, options: [club] })
    await fill('Search clubs', 'bay strid')
    expect(node.querySelector('a[href="/host/setup?club=striders"]')).not.toBeNull()
    await fill('Search clubs', 'missing')
    expect(node.textContent).toContain('No matching clubs')
    expect(node.querySelector('a[href="/host/setup?step=profile"]')).not.toBeNull()
    expect(request).not.toHaveBeenCalled()
  })

  it('preserves the existing public profile for a second club, including after a failed save', async () => {
    await render({
      initialStatus: 'approved',
      requestedStep: 'profile',
      host: { ...host, clubName: 'Oak', homeArea: 'Town', bio: 'Quiet runs' },
    })
    expect(input('Club name').value).toBe('Oak')
    expect(input('Usual area').value).toBe('Town')
    expect(input('What can guests expect?').value).toBe('Quiet runs')
    await fill('What can guests expect?', 'Chatty runs')
    request.mockResolvedValueOnce(Response.json({ error: 'Sign-in required.' }, { status: 401 }))
    await click('Save profile and continue')
    expect(node.querySelector('[role=alert]')?.textContent).toBe('Sign-in required.')
    expect(input('What can guests expect?').value).toBe('Chatty runs')
    expect(editor()).toBeUndefined()
  })
})
