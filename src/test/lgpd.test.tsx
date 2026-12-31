import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { tenantApi } from '../api/staff'
import type { StaffRole } from '../api/types'
import { RequireAuth, useAuth } from '../auth/AuthProvider'
import { SignupPage } from '../domains/admin/AuthPages'
import { CustomerPrivacy } from '../domains/admin/CustomerPrivacy'
import { InactiveCustomers } from '../domains/admin/InactiveCustomers'
import { BookingPage } from '../domains/public/BookingPage'
import { PublicShell } from '../domains/public/PublicShell'
import { ACCEPTED, mockApi, renderApp, renderStaff } from './helpers'

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

const OWNER = { body: { userId: 'u1', tenantId: 't1', role: 'OWNER', name: 'Zé', email: 'ze@t.com', professionalId: null } }
const TENANT = { body: { id: 't1', slug: 'b', name: 'Barbearia', timezone: 'America/Sao_Paulo' } }
const BLOCKED = { status: 428, body: { error: 'Aceite os termos de uso e a política de privacidade para continuar' } }

function Panel() {
  return (
    <>
      <p>painel de {useAuth().tenant.name}</p>
      <button onClick={() => void tenantApi.get().catch(() => {})}>Atualizar</button>
    </>
  )
}
const panel = () => renderApp(
  <Routes>
    <Route path="/painel/login" element={<div>tela de login</div>} />
    <Route path="/painel" element={<RequireAuth><Panel /></RequireAuth>} />
  </Routes>, '/painel')

describe('termos do dono', () => {
  it('428 abre a tela de aceite; aceitar libera o painel, sem loop', async () => {
    const user = userEvent.setup()
    let accepted = true
    const calls = mockApi({
      'GET /api/auth/me': () => OWNER,
      'GET /api/legal/acceptance': () => ({ body: { ...ACCEPTED, required: !accepted } }),
      'GET /api/tenant': () => (accepted ? TENANT : BLOCKED),
      'POST /api/legal/acceptance': () => { accepted = true; return { body: ACCEPTED } },
    })
    panel()

    // os termos mudam de versão com o painel aberto: a próxima chamada volta 428
    await screen.findByText('painel de Barbearia')
    accepted = false
    await user.click(screen.getByRole('button', { name: 'Atualizar' }))

    const accept = await screen.findByRole('button', { name: 'Aceitar e continuar' })
    expect(screen.getByText('Termos de uso')).toBeInTheDocument()
    expect(screen.getByText('Política de privacidade')).toBeInTheDocument()
    expect(screen.getByText('Texto dos termos.')).toBeInTheDocument()
    expect(screen.getAllByText(/Versão rascunho-1/)).toHaveLength(2)
    expect(screen.getAllByText('Rascunho')).toHaveLength(2)
    expect(accept).toBeDisabled()

    await user.click(screen.getByLabelText(/Li e aceito/))
    await user.click(accept)
    expect(await screen.findByText('painel de Barbearia')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ termsVersion: 'rascunho-1', privacyVersion: 'rascunho-1' })

    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('button', { name: 'Aceitar e continuar' })).not.toBeInTheDocument()
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1)
  })

  it('pendência de aceite aparece mesmo com o bloqueio desligado no servidor', async () => {
    mockApi({
      'GET /api/auth/me': () => OWNER, 'GET /api/tenant': () => TENANT,
      'GET /api/legal/acceptance': () => ({ body: { ...ACCEPTED, required: true, enforced: false, acceptedAt: null } }),
    })
    panel()
    expect(await screen.findByRole('button', { name: 'Aceitar e continuar' })).toBeInTheDocument()
  })

  it('gerente não passa pela tela de aceite', async () => {
    const calls = mockApi({ 'GET /api/auth/me': () => ({ body: { ...OWNER.body, role: 'MANAGER' } }), 'GET /api/tenant': () => TENANT })
    panel()
    expect(await screen.findByText('painel de Barbearia')).toBeInTheDocument()
    expect(calls.some((c) => c.path.startsWith('/api/legal'))).toBe(false)
  })

  it('cadastro exige o aceite e envia as versões exibidas', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/auth/me': () => ({ status: 401, body: { error: 'Não autenticado' } }),
      'POST /api/auth/signup': () => ({ status: 201, body: { userId: 'u1', tenantId: 't1', role: 'OWNER', name: 'Zé' } }),
    })
    renderApp(<Routes><Route path="/painel/cadastro" element={<SignupPage />} /><Route path="*" element={<div>painel</div>} /></Routes>, '/painel/cadastro')
    await user.type(await screen.findByLabelText('Nome do estabelecimento'), 'Barbearia')
    await user.type(screen.getByLabelText('Seu nome'), 'Zé Dono')
    await user.type(screen.getByLabelText('E-mail'), 'ze@t.com')
    await user.type(screen.getByLabelText('Senha'), 'senha-forte-123')
    const box = await screen.findByLabelText(/Li e aceito/)
    expect(box).not.toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Criar minha agenda' }))
    expect(await screen.findByText(/marque que leu e aceita/)).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)

    await user.click(box)
    await user.click(screen.getByRole('button', { name: 'Criar minha agenda' }))
    expect(await screen.findByText('painel')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ acceptedTermsVersion: 'rascunho-1', acceptedPrivacyVersion: 'rascunho-1' })
  })
})

describe('consentimento no link público', () => {
  const SLOT = { professionalId: 'p1', professionalName: 'João', startAt: '2030-01-15T13:30:00Z', localStart: '2030-01-15T10:30' }
  const INFO = {
    name: 'Barbearia', slug: 'b', logoUrl: null, primaryColor: null, secondaryColor: null, address: null, phone: null,
    timezone: 'America/Sao_Paulo', hours: [], items: [{ id: 'i1', name: 'Corte', kind: 'SERVICE', parts: [], minPriceCents: 4000 }],
    professionals: [{ id: 'p1', displayName: 'João', offers: [{ itemId: 'i1', durationMin: 30, priceCents: 4000 }] }],
  }

  it('transacional obrigatório e marketing opcional, desmarcado por padrão; os dois vão na reserva e na confirmação', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/public/b': () => ({ body: INFO }),
      'GET /api/public/b/availability': () => ({ body: { available: true, exact: SLOT, suggestions: [] } }),
      'POST /api/public/b/appointments': () => ({ status: 201, body: { appointmentId: 'a1', professionalId: 'p1', startAt: SLOT.startAt, holdExpiresAt: new Date(Date.now() + 600_000).toISOString(), confirmed: false } }),
      'POST /api/public/b/appointments/a1/confirm': () => ({ body: { appointment: { id: 'a1', status: 'CONFIRMED', startAt: SLOT.startAt, endAt: SLOT.startAt, professionalId: 'p1', professionalName: 'João', serviceId: 'i1', serviceName: 'Corte', priceCents: 4000 } } }),
    })
    renderApp(<Routes><Route path="/b/:slug" element={<PublicShell />}><Route index element={<BookingPage />} /></Route></Routes>, '/b/b')
    await user.click(await screen.findByRole('button', { name: /Corte/ }))
    await user.click(await screen.findByRole('button', { name: /Qualquer profissional/ }))
    await user.click(await screen.findByRole('button', { name: 'Ver horário' }))
    await user.click(await screen.findByRole('button', { name: 'Escolher este horário' }))

    const transactional = await screen.findByLabelText('Concordo em receber mensagens sobre o meu agendamento')
    const marketing = screen.getByLabelText('Aceito que este estabelecimento entre em contato')
    expect(transactional).not.toBeChecked()
    expect(marketing).not.toBeChecked()
    expect(screen.getByRole('link', { name: /Ler os termos/ })).toHaveAttribute('href', '/b/b/termos')

    await user.type(screen.getByLabelText('Nome'), 'Maria Cliente')
    await user.type(screen.getByLabelText('E-mail'), 'maria@teste.com')
    await user.type(screen.getByLabelText(/Celular/), '15999990003')
    await user.click(screen.getByRole('button', { name: /Reservar/ }))
    expect(await screen.findByText(/Para agendar, marque/)).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)

    await user.click(transactional)
    await user.click(screen.getByRole('button', { name: /Reservar/ }))
    await user.type(await screen.findByLabelText(/Código de 6/), '123456')
    await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }))
    expect(await screen.findByText('Agendamento confirmado!')).toBeInTheDocument()

    const [hold, confirm] = calls.filter((c) => c.method === 'POST')
    expect(hold.body).toMatchObject({ transactionalConsent: true, marketingConsent: false })
    expect(confirm.body).toEqual({ code: '123456', transactionalConsent: true, marketingConsent: false })
  })
})

describe('privacidade na ficha do cliente', () => {
  const ANA = { id: 'c1', name: 'Ana Souza', email: null, phone: '+5515999990001', phoneVerified: true, absenceCount: 0, absenceLevel: 'NUNCA_FALTA' as const, blocked: false }
  const routes = {
    'GET /api/customers/c1/consents': () => ({ body: { customerId: 'c1', transactional: true, marketing: false, history: [
      { id: 'h1', type: 'TRANSACTIONAL', textVersion: 'rascunho-1', source: 'LINK', grantedAt: '2027-01-10T13:00:00Z', revokedAt: null, revokedSource: null },
      { id: 'h2', type: 'MARKETING', textVersion: 'rascunho-1', source: 'LINK', grantedAt: '2027-01-10T13:00:00Z', revokedAt: '2027-01-11T13:00:00Z', revokedSource: 'PANEL' },
    ] } }),
    'GET /api/customers/c1/reactivation': () => ({ body: { customerId: 'c1', optOut: false, optOutAt: null, optOutByName: null, lastContactAt: null, contacts: [] } }),
    'GET /api/customers/c1/export': () => ({ body: { exportedAt: '2027-01-12T15:00:00Z', customer: { id: 'c1', name: 'Ana Souza' } } }),
    'POST /api/customers/c1/anonymize': () => ({ body: { customerId: 'c1', anonymizedAt: '2027-01-12T15:00:00Z', cancelledAppointments: 2 } }),
  }
  const record = (role: StaffRole) => renderStaff(role, <CustomerPrivacy customer={ANA} />, routes)

  it('mostra consentimentos e por que não pode ser chamado', async () => {
    record('PROFESSIONAL')
    expect(await screen.findByText('Autorizado em 10/01/2027, pelo link')).toBeInTheDocument()
    expect(screen.getByText('Cancelado em 11/01/2027')).toBeInTheDocument()
    expect(await screen.findByText('Não pode ser chamado para reativação')).toBeInTheDocument()
    expect(screen.getByText(/Ainda não autorizou esse contato/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Exportar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Excluir/ })).not.toBeInTheDocument()
  })

  it('gerente exporta e baixa o JSON, mas não exclui', async () => {
    const user = userEvent.setup()
    let blob: Blob | undefined
    URL.createObjectURL = vi.fn((b: Blob) => { blob = b; return 'blob:x' })
    URL.revokeObjectURL = vi.fn()
    let downloaded = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { downloaded = this.download })
    const calls = record('MANAGER')

    await user.click(await screen.findByRole('button', { name: 'Exportar dados (JSON)' }))
    await waitFor(() => expect(downloaded).toBe('dados-cliente-c1.json'))
    expect(blob!.type).toBe('application/json')
    expect(JSON.parse(await blob!.text())).toMatchObject({ customer: { name: 'Ana Souza' } })
    expect(calls.filter((c) => c.path === '/api/customers/c1/export')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /Excluir/ })).not.toBeInTheDocument()
  })

  it('dono exclui só depois de digitar o nome, e vê quantos agendamentos foram cancelados', async () => {
    const user = userEvent.setup()
    const calls = record('OWNER')
    await user.click(await screen.findByRole('button', { name: 'Excluir dados do cliente' }))
    expect(screen.getByText(/pagamentos e comissão continuam no financeiro/)).toBeInTheDocument()
    expect(screen.getByText(/agendamentos futuros são cancelados/)).toBeInTheDocument()
    const confirm = screen.getByRole('button', { name: 'Excluir definitivamente' })
    expect(confirm).toBeDisabled()

    await user.type(screen.getByLabelText(/digite o nome do cliente/), 'Ana')
    expect(confirm).toBeDisabled()
    await user.type(screen.getByLabelText(/digite o nome do cliente/), ' Souza')
    await user.type(screen.getByLabelText('Motivo (opcional)'), 'Pedido no balcão')
    await user.click(confirm)

    expect(await screen.findByText('2 agendamentos futuros foram cancelados.', { exact: false })).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')).toMatchObject({ path: '/api/customers/c1/anonymize', body: { reason: 'Pedido no balcão' } })
  })
})

describe('sumido sem consentimento de marketing', () => {
  const base = {
    phone: '+5515999990001', neverVisited: false, lastVisitAt: '2026-11-01T15:00:00Z', daysSinceLastVisit: 60, customerSince: '2026-01-01T12:00:00Z',
    completedVisits: 3, totalSpentCents: 9000, topService: null, lastContactedAt: null, lastContactedByName: null,
  }
  it('aparece marcado, com o motivo e sem a ação de marcar contato', async () => {
    renderStaff('OWNER', <InactiveCustomers />, { 'GET /api/customers/inactive': () => ({ body: [
      { ...base, customerId: 'c1', name: 'João', marketingConsent: false, eligible: false },
      { ...base, customerId: 'c2', name: 'Bia', marketingConsent: true, eligible: true },
    ] }) })
    const joao = within((await screen.findByText('João')).closest('li')!)
    expect(joao.getByText('Sem autorização de contato')).toBeInTheDocument()
    expect(joao.getByText(/ainda não autorizou contato de reativação/)).toBeInTheDocument()
    expect(joao.queryByRole('button', { name: 'Marcar contatado' })).not.toBeInTheDocument()
    expect(joao.queryByRole('link')).not.toBeInTheDocument()

    const bia = within(screen.getByText('Bia').closest('li')!)
    expect(bia.getByRole('button', { name: 'Marcar contatado' })).toBeInTheDocument()
    expect(bia.queryByText('Sem autorização de contato')).not.toBeInTheDocument()
  })
})
