import type { StaffRole } from '../api/types'
import { useAuth } from './AuthProvider'

export type Action =
  | 'panel:manage'            // OWNER, MANAGER — acessa painel owner
  | 'professional:deactivate' // OWNER — desativar profissional
  | 'tenant:write'            // OWNER — editar configurações do tenant

const RULES: Record<Action, StaffRole[]> = {
  'panel:manage': ['OWNER', 'MANAGER'],
  'professional:deactivate': ['OWNER'],
  'tenant:write': ['OWNER'],
}

export function checkPermission(role: StaffRole, action: Action): boolean {
  return RULES[action].includes(role)
}

export function usePermission() {
  const { me } = useAuth()
  return { can: (action: Action) => checkPermission(me.role, action) }
}
