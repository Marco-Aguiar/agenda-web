import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import type { StaffRole } from '../api/types'
import { RequireAuth } from '../auth/AuthProvider'
import { ToastProvider } from '../components/ui/Toast'

type Handler = (url: URL, init: RequestInit) => { status?: number; body?: unknown }

export const LEGAL = {
  terms: { version: 'rascunho-1', effectiveDate: '2026-12-30', url: null, text: '# Termos de Uso\n\nTexto dos termos.' },
  privacy: { version: 'rascunho-1', effectiveDate: '2026-12-30', url: null, text: '# Política de Privacidade\n\nTexto da política.' },
  transactionalConsent: { version: 'rascunho-1', text: 'Concordo em receber mensagens sobre o meu agendamento' },
  marketingConsent: { version: 'rascunho-1', text: 'Aceito que este estabelecimento entre em contato' },
}
export const ACCEPTED = { required: false, enforced: true, termsVersion: 'rascunho-1', privacyVersion: 'rascunho-1', acceptedAt: '2026-12-30T12:00:00Z' }

/** Simula o backend: cada rota devolve o que o teste definir. Rotas sem handler devolvem 404. Termos já aceitos, salvo se o teste disser outra coisa. */
export function mockApi(custom: Record<string, Handler>) {
  const routes: Record<string, Handler> = { 'GET /api/legal': () => ({ body: LEGAL }), 'GET /api/legal/acceptance': () => ({ body: ACCEPTED }), ...custom }
  const calls: { method: string; path: string; body: unknown; headers: Headers; credentials?: RequestCredentials }[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), 'http://localhost')
    const method = init.method ?? 'GET'
    calls.push({ method, path: url.pathname + url.search, body: init.body ? JSON.parse(String(init.body)) : undefined, headers: new Headers(init.headers), credentials: init.credentials })
    const handler = routes[`${method} ${url.pathname}`]
    const result = handler ? handler(url, init) : { status: 404, body: { error: 'Rota não simulada' } }
    const status = result.status ?? 200
    return new Response(status === 204 ? null : JSON.stringify(result.body ?? {}), { status, headers: { 'Content-Type': 'application/json' } })
  }))
  return calls
}

export function renderApp(ui: ReactNode, route: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

/** Renderiza uma tela do painel já autenticada no papel informado. */
export function renderStaff(role: StaffRole, page: ReactNode, routes: Record<string, Handler>, path = '/x', pattern = '/x') {
  const calls = mockApi({
    'GET /api/auth/me': () => ({ body: { userId: 'u1', tenantId: 't1', role, name: 'Zé', email: 'ze@t.com', professionalId: 'p1' } }),
    'GET /api/tenant': () => ({ body: { id: 't1', slug: 'b', name: 'B', timezone: 'America/Sao_Paulo' } }),
    'GET /api/professionals': () => ({ body: [] }),
    ...routes,
  })
  renderApp(<Routes><Route path={pattern} element={<RequireAuth>{page}</RequireAuth>} /></Routes>, path)
  return calls
}
