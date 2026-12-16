// @vitest-environment node
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ getCurrentHost: vi.fn(), update: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: { host: { update: mocks.update } } }))
vi.mock('@/lib/host-auth', () => ({ getCurrentHost: mocks.getCurrentHost }))

import { PATCH } from '@/app/api/account/me/route'

function save(fields: object) {
  return PATCH(
    new NextRequest('https://example.com/api/account/me', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(fields),
    }),
  )
}

describe('organiser introduction on the public host profile', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.getCurrentHost.mockResolvedValue({ id: 'current-host' })
  })

  it('requires a signed-in host', async () => {
    mocks.getCurrentHost.mockResolvedValue(null)
    expect((await save({ name: 'Aly' })).status).toBe(401)
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it('saves the signed-in host’s public introduction without granting club ownership', async () => {
    const profile = {
      name: 'Aly',
      clubName: 'Sunday Striders',
      homeArea: 'Marina Bay',
      bio: 'We run for coffee.',
    }
    mocks.update.mockResolvedValue(profile)
    const response = await save({
      ...profile,
      name: ' Aly ',
      hostId: 'other',
      email: 'other@example.com',
      communitySlug: 'sunday-striders',
      isVerified: true,
    })
    expect(await response.json()).toMatchObject({ ok: true, account: profile })
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'current-host' }, data: profile }),
    )
  })

  it('leaves omitted values untouched and can clear optional fields', async () => {
    await save({ bio: '  ', homeArea: '' })
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { bio: null, homeArea: null } }),
    )
  })

  it.each([
    ['name', 120],
    ['clubName', 120],
    ['homeArea', 80],
    ['bio', 500],
  ] as const)('rejects a %s longer than %i characters', async (field, limit) => {
    const response = await save({ [field]: 'a'.repeat(limit + 1) })
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ error: expect.any(String) })
    expect(mocks.update).not.toHaveBeenCalled()
  })
})
