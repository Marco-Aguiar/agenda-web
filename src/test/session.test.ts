import { describe, expect, it, vi } from 'vitest'
import { authApi } from '../api/staff'
import { staffSession } from '../api/session'

describe('staff() — 401 limpa token', () => {
  it('resposta 401 → remove token e relança erro', async () => {
    staffSession.set('tok-valido')
    vi.stubGlobal('fetch', vi.fn(async () =>
      new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }),
    ))

    await expect(authApi.me()).rejects.toMatchObject({ status: 401 })
    expect(staffSession.get()).toBeNull()
  })
})
