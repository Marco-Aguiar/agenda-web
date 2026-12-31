import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo } from 'react'
import type { ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { authApi, tenantApi } from '../api/staff'
import { ApiError } from '../api/client'
import { UNAUTHORIZED } from '../api/session'
import type { MeResponse, Tenant } from '../api/types'
import { ErrorNote, Spinner } from '../components/ui/feedback'
import { useToast } from '../components/ui/Toast'

interface AuthValue {
  me: MeResponse
  tenant: Tenant
  logout: () => void
  switchTenant: (tenantId: string) => Promise<void>
}

const Ctx = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth precisa estar dentro de uma rota protegida')
  return ctx
}

/** Quem está logado, segundo o servidor: `null` sem sessão, `undefined` enquanto pergunta. */
export function useSession() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await authApi.me()
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null
        throw e
      }
    },
    retry: false,
    staleTime: 5 * 60_000,
  })
}

/** Protege as rotas do painel: sem login volta para a tela de entrada; com login carrega o usuário e o estabelecimento. */
export function RequireAuth({ children }: { children?: ReactNode }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const me = useSession()
  const tenant = useQuery({ queryKey: ['tenant'], queryFn: tenantApi.get, enabled: me.data !== null, retry: false, staleTime: 5 * 60_000 })

  /** Deixa marcado que não há ninguém logado. */
  const drop = useCallback(async () => {
    // um /me ainda no ar não pode responder depois e "relogar" a tela
    await queryClient.cancelQueries({ queryKey: ['me'] })
    queryClient.setQueryData(['me'], null)
  }, [queryClient])

  // Sem sessão, esquece os dados carregados. Depois do render, para nenhuma consulta montada buscar de novo.
  useEffect(() => {
    if (me.data === null) queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
  }, [me.data, queryClient])

  useEffect(() => {
    window.addEventListener(UNAUTHORIZED, drop)
    return () => window.removeEventListener(UNAUTHORIZED, drop)
  }, [drop])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
      await drop()
    } catch (e) {
      // o cookie continua valendo: não dá para fingir que saiu
      toast.error(e)
    }
  }, [drop, toast])

  const switchTenant = useCallback(async (tenantId: string) => {
    try {
      await authApi.switchTenant(tenantId)
      await queryClient.resetQueries()
    } catch (e) {
      toast.error(e)
    }
  }, [queryClient, toast])

  const value = useMemo<AuthValue | null>(
    () => (me.data && tenant.data ? { me: me.data, tenant: tenant.data, logout, switchTenant } : null),
    [me.data, tenant.data, logout, switchTenant],
  )

  if (me.data === null) return <Navigate to="/painel/login" replace />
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
  const { me } = useAuth()
  if (me.role !== 'OWNER' && me.role !== 'MANAGER') return <Navigate to="/painel" replace />
  return <>{children ?? <Outlet />}</>
}
