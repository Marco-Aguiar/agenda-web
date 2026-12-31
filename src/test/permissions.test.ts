import { describe, expect, it } from 'vitest'
import { checkPermission } from '../auth/usePermission'
import type { Action } from '../auth/usePermission'

const ACTIONS: Action[] = ['panel:manage', 'professional:deactivate', 'tenant:write', 'commission:write', 'payment:correct']

describe('checkPermission', () => {
  it.each(ACTIONS)('OWNER pode tudo — %s', (action) => {
    expect(checkPermission('OWNER', action)).toBe(true)
  })

  it('MANAGER — panel:manage', () => {
    expect(checkPermission('MANAGER', 'panel:manage')).toBe(true)
  })

  it.each(['professional:deactivate', 'tenant:write', 'commission:write'] as Action[])('MANAGER não pode — %s', (action) => {
    expect(checkPermission('MANAGER', action)).toBe(false)
  })

  it.each(ACTIONS)('PROFESSIONAL não pode nada — %s', (action) => {
    expect(checkPermission('PROFESSIONAL', action)).toBe(false)
  })

  it.each(ACTIONS)('EMPLOYEE não pode nada — %s', (action) => {
    expect(checkPermission('EMPLOYEE', action)).toBe(false)
  })
})
