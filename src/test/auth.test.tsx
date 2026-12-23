import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { RequireAuth, RequireOwner } from '../auth/AuthProvider'
import { mockApi, renderApp } from './helpers'
import type { StaffRole } from '../api/types'

const TENANT = {
  id: 't1', slug: 'barbearia', name: 'Barbearia', timezone: 'America/Sao_Paulo',
  logoUrl: null, primaryColor: null, secondaryColor: null, address: null, phone: null,
  whatsappPhoneId: null, minCancelNoticeMin: 0, autoCompleteHours: 24, trialEndsAt: null,
}

function setupAuth(role: StaffRole) {
  localStorage.setItem('agenda.staff.token', 'tok')
  mockApi({
    'GET /api/auth/me': () => ({ body: { userId: 'u1', tenantId: 't1', role, name: 'Zé', email: 'ze@t.com', professionalId: null } }),
    'GET /api/tenant': () => ({ body: TENANT }),
  })
}

function renderPanel(route: string) {
  return renderApp(
    <Routes>
      <Route path="/painel/login" element={<div>login</div>} />
      <Route path="/painel" element={<RequireAuth />}>
        <Route index element={<div>agenda</div>} />
        <Route element={<RequireOwner />}>
          <Route path="equipe" element={<div>equipe</div>} />
        </Route>
      </Route>
    </Routes>,
    route,
  )
}

describe('RequireAuth', () => {
  it('sem token → redireciona para login', () => {
    renderPanel('/painel')
    expect(screen.getByText('login')).toBeInTheDocument()
  })

  it('com token válido → renderiza painel', async () => {
    setupAuth('OWNER')
    renderPanel('/painel')
    await waitFor(() => expect(screen.getByText('agenda')).toBeInTheDocument())
  })
})

describe('RequireOwner', () => {
  it('PROFESSIONAL → redireciona para /painel', async () => {
    setupAuth('PROFESSIONAL')
    renderPanel('/painel/equipe')
    await waitFor(() => expect(screen.getByText('agenda')).toBeInTheDocument())
    expect(screen.queryByText('equipe')).not.toBeInTheDocument()
  })

  it.each(['OWNER', 'MANAGER'] as StaffRole[])('%s → renderiza rota protegida', async (role) => {
    setupAuth(role)
    renderPanel('/painel/equipe')
    await waitFor(() => expect(screen.getByText('equipe')).toBeInTheDocument())
  })
})
