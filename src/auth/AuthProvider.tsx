import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { authApi, tenantApi } from '../api/staff'
import { staffSession } from '../api/session'
import type { MeResponse, Tenant } from '../api/types'
import { ErrorNote, Spinner } from '../components/ui/feedback'

interface AuthValue {
  me: MeResponse
  tenant: Tenant
  isOwner: boolean
  canManage: boolean // OWNER ou MANAGER
  logout: () => void
  switchTenant: (tenantId: string) => Promise<void>
}

const Ctx = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth precisa estar dentro de uma rota protegida')
  return ctx
}

export function useStaffToken(): string | null {
  return useSyncExternalStore(staffSession.subscribe, staffSession.get)
}

/** Protege as rotas do painel: sem login volta para a tela de entrada; com login carrega o usuário e o estabelecimento. */
export function RequireAuth({ children }: { children?: ReactNode }) {
  const token = useStaffToken()
  const queryClient = useQueryClient()
  const me = useQuery({ queryKey: ['me', token], queryFn: authApi.me, enabled: !!token, retry: false, staleTime: 5 * 60_000 })
  const tenant = useQuery({ queryKey: ['tenant', token], queryFn: tenantApi.get, enabled: !!token, retry: false, staleTime: 5 * 60_000 })

  const logout = useCallback(() => {
    staffSession.clear()
    queryClient.clear()
  }, [queryClient])

  const switchTenant = useCallback(async (tenantId: string) => {
    const { token } = await authApi.switchTenant(tenantId)
    queryClient.clear()
    staffSession.set(token)
  }, [queryClient])

  const value = useMemo<AuthValue | null>(
    () => (me.data && tenant.data ? { me: me.data, tenant: tenant.data, isOwner: me.data.role === 'OWNER', canManage: me.data.role === 'OWNER' || me.data.role === 'MANAGER', logout, switchTenant } : null),
    [me.data, tenant.data, logout, switchTenant],
  )

  if (!token) return <Navigate to="/painel/login" replace />
  if (me.isError || tenant.isError) {
    return (
      <main className="mx-auto max-w-md px-5 py-16">
        <ErrorNote error={me.error ?? tenant.error} onRetry={() => { me.refetch(); tenant.refetch() }} />
      </main>
    )
  }
  if (!value) return <Spinner label="Entrando" />
  return <Ctx.Provider value={value}>{children ?? <Outlet />}</Ctx.Provider>
}

/** Dono e gerente acessam. Profissional volta para a agenda. */
export function RequireOwner({ children }: { children?: ReactNode }) {
  const { canManage } = useAuth()
  if (!canManage) return <Navigate to="/painel" replace />
  return <>{children ?? <Outlet />}</>
}
