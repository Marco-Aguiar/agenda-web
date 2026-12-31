import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { purgeLegacyTokens } from '../api/session'
import { RequireAuth, useAuth } from '../auth/AuthProvider'
import { AdminLayout } from '../domains/admin/AdminLayout'
import { mockApi, renderApp } from './helpers'

afterEach(() => vi.unstubAllGlobals())

const me = (tenantId = 't1') => ({ body: { userId: 'u1', tenantId, role: 'OWNER', name: 'Zé', email: 'ze@t.com', professionalId: null } })
const tenant = () => ({ body: { id: 't1', slug: 'b', name: 'Barbearia', timezone: 'America/Sao_Paulo' } })
const anon = () => ({ status: 401, body: { error: 'Não autenticado' } })

function Panel() {
  const { me, logout, switchTenant } = useAuth()
  return (
    <>
      <p>painel {me.tenantId}</p>
      <button onClick={logout}>Sair</button>
      <button onClick={() => switchTenant('t2')}>Trocar</button>
    </>
  )
}

function renderPanel(route = '/painel') {
  return renderApp(
    <Routes>
      <Route path="/painel/login" element={<div>tela de login</div>} />
      <Route path="/painel" element={<RequireAuth><Panel /></RequireAuth>} />
    </Routes>,
    route,
  )
}

describe('sessão da equipe', () => {
  it('recarregar mantém a sessão pelo /api/auth/me, sem nada no navegador', async () => {
    const calls = mockApi({ 'GET /api/auth/me': () => me(), 'GET /api/tenant': tenant })
    renderPanel()
    expect(await screen.findByText('painel t1')).toBeInTheDocument()
    expect(calls.some((c) => c.path === '/api/auth/me')).toBe(true)
    expect(calls.every((c) => !c.headers.has('Authorization') && c.credentials === 'same-origin')).toBe(true)
  })

  it('sair chama o logout e volta para o login', async () => {
    const calls = mockApi({ 'GET /api/auth/me': () => me(), 'GET /api/tenant': tenant, 'POST /api/auth/logout': () => ({ status: 204 }) })
    renderPanel()
    await userEvent.click(await screen.findByRole('button', { name: 'Sair' }))
    expect(await screen.findByText('tela de login')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST' && c.path === '/api/auth/logout')).toBe(true)
  })

  it('logout que falha não finge que saiu', async () => {
    mockApi({ 'GET /api/auth/me': () => me(), 'GET /api/tenant': tenant, 'POST /api/auth/logout': () => ({ status: 500, body: { error: 'Erro interno' } }) })
    renderPanel()
    await userEvent.click(await screen.findByRole('button', { name: 'Sair' }))
    expect(await screen.findByText('Erro interno')).toBeInTheDocument()
    expect(screen.getByText('painel t1')).toBeInTheDocument()
  })

  it('401 em rota protegida manda para o login, sem loop', async () => {
    const calls = mockApi({ 'GET /api/auth/me': () => me(), 'GET /api/tenant': anon })
    renderPanel()
    expect(await screen.findByText('tela de login')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 50))
    expect(calls.map((c) => c.path).filter((p) => !p.startsWith('/api/legal'))).toEqual(['/api/auth/me', '/api/tenant'])
  })

  it('trocar de estabelecimento recarrega o /me', async () => {
    let current = 't1'
    mockApi({
      'GET /api/auth/me': () => me(current),
      'GET /api/tenant': tenant,
      'POST /api/auth/switch-tenant': () => { current = 't2'; return { body: { token: 'ignorado' } } },
    })
    renderPanel()
    await userEvent.click(await screen.findByRole('button', { name: 'Trocar' }))
    expect(await screen.findByText('painel t2')).toBeInTheDocument()
    expect(localStorage.length).toBe(0)
  })

  it('retorno do Google Agenda avisa e mantém o painel', async () => {
    mockApi({ 'GET /api/auth/me': () => me(), 'GET /api/tenant': tenant, 'GET /api/notifications': () => ({ body: [] }) })
    renderApp(
      <Routes><Route path="/painel" element={<RequireAuth><AdminLayout /></RequireAuth>} /></Routes>,
      '/painel?google_connected=true',
    )
    expect(await screen.findByText('Google Agenda conectado com sucesso!')).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByText('Barbearia').length).toBeGreaterThan(0))
  })
})

describe('tokens antigos', () => {
  it('são apagados na subida; o resto fica', () => {
    localStorage.setItem('agenda.staff.token', 'a')
    localStorage.setItem('agenda.customer.um', 'b')
    localStorage.setItem('agenda.customer.dois', 'c')
    localStorage.setItem('outra-chave', 'd')
    purgeLegacyTokens()
    expect(Object.keys(localStorage)).toEqual(['outra-chave'])
  })
})
