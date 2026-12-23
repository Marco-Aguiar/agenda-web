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

export function usePermission() {
  const { me } = useAuth()
  const role = me.role
  return { can: (action: Action) => RULES[action].includes(role) }
}
