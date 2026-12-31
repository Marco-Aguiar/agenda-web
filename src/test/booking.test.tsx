import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { BookingPage } from '../domains/public/BookingPage'
import { ManagePage } from '../domains/public/ManagePage'
import { PublicShell } from '../domains/public/PublicShell'
import { LoginPage } from '../domains/admin/AuthPages'
import { mockApi, renderApp } from './helpers'

const INFO = {
  name: 'Barbearia Teste', slug: 'barbearia-teste', logoUrl: null, primaryColor: '#1F2937', secondaryColor: '#F59E0B',
  address: 'Rua das Flores, 100', phone: '(15) 3333-4444', timezone: 'America/Sao_Paulo', hours: [],
  items: [{ id: 'item-corte', name: 'Corte', kind: 'SERVICE', parts: [], minPriceCents: 4000 }],
  professionals: [{ id: 'pro-joao', displayName: 'João Barbeiro', offers: [{ itemId: 'item-corte', durationMin: 30, priceCents: 4000 }] }],
}
const SLOT = { professionalId: 'pro-joao', professionalName: 'João Barbeiro', startAt: '2030-01-15T13:30:00Z', localStart: '2030-01-15T10:30' }
const APPOINTMENT = {
  id: 'appt-1', status: 'CONFIRMED', startAt: SLOT.startAt, endAt: '2030-01-15T14:05:00Z', professionalId: 'pro-joao',
  professionalName: 'João Barbeiro', serviceId: 'item-corte', serviceName: 'Corte', priceCents: 4000,
}

function bookingApp() {
  return (
    <Routes>
      <Route path="/b/:slug" element={<PublicShell />}>
        <Route index element={<BookingPage />} />
        <Route path="meus-agendamentos" element={<ManagePage />} />
      </Route>
      <Route path="/painel/login" element={<LoginPage />} />
    </Routes>
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('agendamento pelo link público', () => {
  it('caminho completo: serviço, profissional, horário, dados, código e confirmação', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'GET /api/public/barbearia-teste/availability': () => ({ body: { available: false, exact: null, suggestions: [SLOT] } }),
      'POST /api/public/barbearia-teste/appointments': () => ({
        status: 201, body: { appointmentId: 'appt-1', professionalId: 'pro-joao', startAt: SLOT.startAt, holdExpiresAt: new Date(Date.now() + 10 * 60_000).toISOString() },
      }),
      'POST /api/public/barbearia-teste/appointments/appt-1/confirm': () => ({ body: { token: 'token-do-cliente', appointment: APPOINTMENT } }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste')

    await user.click(await screen.findByRole('button', { name: /Corte/ }))
    await user.click(await screen.findByRole('button', { name: /João Barbeiro/ }))
    await user.click(await screen.findByRole('button', { name: 'Ver horário' }))

    expect(await screen.findByText(/não está livre/)).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: /15\/01 às 10:30/ }))

    await user.type(await screen.findByLabelText('Nome'), 'Maria Cliente')
    await user.type(screen.getByLabelText('E-mail'), 'maria@teste.com')
    await user.type(screen.getByLabelText(/Celular/), '15999990003')
    await user.click(screen.getByRole('button', { name: /Reservar/ }))

    expect(await screen.findByText('Digite o código')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Código de 6/), '123456')
    await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }))

    expect(await screen.findByText('Agendamento confirmado!')).toBeInTheDocument()
    expect(localStorage.getItem('agenda.customer.barbearia-teste')).toBe('token-do-cliente')

    const hold = calls.find((c) => c.method === 'POST' && c.path.endsWith('/appointments'))!
    expect(hold.body).toMatchObject({ itemId: 'item-corte', professionalId: 'pro-joao', at: '2030-01-15T10:30', name: 'Maria Cliente', phone: '(15) 99999-0003' })
    const availability = calls.find((c) => c.path.includes('/availability'))!
    expect(availability.path).toContain('professionalId=pro-joao')
  })

  it('"qualquer profissional" não envia professionalId na busca', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'GET /api/public/barbearia-teste/availability': () => ({ body: { available: true, exact: SLOT, suggestions: [] } }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await user.click(await screen.findByRole('button', { name: /Corte/ }))
    await user.click(await screen.findByRole('button', { name: /Qualquer profissional/ }))
    await user.click(await screen.findByRole('button', { name: 'Ver horário' }))
    expect(await screen.findByText('Esse horário está livre!')).toBeInTheDocument()
    expect(calls.find((c) => c.path.includes('/availability'))!.path).not.toContain('professionalId')
  })

  it('"qualquer profissional" reserva sem professionalId, para o rodízio decidir', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'GET /api/public/barbearia-teste/availability': () => ({ body: { available: true, exact: SLOT, suggestions: [] } }),
      'POST /api/public/barbearia-teste/appointments': () => ({
        status: 201, body: { appointmentId: 'appt-1', professionalId: 'pro-joao', startAt: SLOT.startAt, holdExpiresAt: new Date(Date.now() + 10 * 60_000).toISOString() },
      }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await user.click(await screen.findByRole('button', { name: /Corte/ }))
    await user.click(await screen.findByRole('button', { name: /Qualquer profissional/ }))
    await user.click(await screen.findByRole('button', { name: 'Ver horário' }))
    // o nome da previsão não aparece: só é definitivo depois de reservar
    expect(await screen.findByText('Esse horário está livre!')).toBeInTheDocument()
    expect(screen.queryByText(/João Barbeiro/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Escolher este horário' }))
    await user.type(await screen.findByLabelText('Nome'), 'Maria Cliente')
    await user.type(screen.getByLabelText('E-mail'), 'maria@teste.com')
    await user.type(screen.getByLabelText(/Celular/), '15999990003')
    await user.click(screen.getByRole('button', { name: /Reservar/ }))
    await screen.findByText('Digite o código')
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ professionalId: null })
  })

  it('volta para a escolha de horário quando alguém ocupou o horário antes', async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'GET /api/public/barbearia-teste/availability': () => ({ body: { available: true, exact: SLOT, suggestions: [] } }),
      'POST /api/public/barbearia-teste/appointments': () => ({ status: 409, body: { error: 'Esse horário acabou de ser ocupado. Escolha outro' } }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await user.click(await screen.findByRole('button', { name: /Corte/ }))
    await user.click(await screen.findByRole('button', { name: /Qualquer profissional/ }))
    await user.click(await screen.findByRole('button', { name: 'Ver horário' }))
    await user.click(await screen.findByRole('button', { name: 'Escolher este horário' }))
    await user.type(await screen.findByLabelText('Nome'), 'Maria')
    await user.type(screen.getByLabelText('E-mail'), 'maria@teste.com')
    await user.type(screen.getByLabelText(/Celular/), '15999990003')
    await user.click(screen.getByRole('button', { name: /Reservar/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('acabou de ser ocupado')
    expect(screen.getByText('Quando?')).toBeInTheDocument()
  })

  it('valida os dados antes de enviar', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'GET /api/public/barbearia-teste/availability': () => ({ body: { available: true, exact: SLOT, suggestions: [] } }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await user.click(await screen.findByRole('button', { name: /Corte/ }))
    await user.click(await screen.findByRole('button', { name: /Qualquer profissional/ }))
    await user.click(await screen.findByRole('button', { name: 'Ver horário' }))
    await user.click(await screen.findByRole('button', { name: 'Escolher este horário' }))
    await user.click(await screen.findByRole('button', { name: /Reservar/ }))
    expect(await screen.findByText('Informe seu nome')).toBeInTheDocument()
    expect(screen.getByText('Informe um e-mail válido')).toBeInTheDocument()
    expect(screen.getByText('Informe o celular com DDD')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('mostra aviso claro quando o estabelecimento não existe', async () => {
    mockApi({ 'GET /api/public/nao-existe': () => ({ status: 404, body: { error: 'Estabelecimento não encontrado' } }) })
    renderApp(bookingApp(), '/b/nao-existe')
    expect(await screen.findByText('Não encontramos esta agenda')).toBeInTheDocument()
  })
})

describe('área do cliente', () => {
  it('pede o celular, depois o código, e lista os agendamentos', async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'POST /api/public/barbearia-teste/me/code': () => ({ body: { sent: true } }),
      'POST /api/public/barbearia-teste/me/token': () => ({ body: { token: 'tok' } }),
      'GET /api/public/barbearia-teste/me/appointments': () => ({ body: [APPOINTMENT] }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste/meus-agendamentos')
    await user.type(await screen.findByLabelText('Celular'), '15999990003')
    await user.click(screen.getByRole('button', { name: 'Enviar código' }))
    await user.type(await screen.findByLabelText(/Código de 6/), '654321')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Corte')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remarcar' })).toBeInTheDocument()
    expect(localStorage.getItem('agenda.customer.barbearia-teste')).toBe('tok')
  })

  it('cancela com confirmação e avisa quando conta como falta', async () => {
    const user = userEvent.setup()
    localStorage.setItem('agenda.customer.barbearia-teste', 'tok')
    const calls = mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'GET /api/public/barbearia-teste/me/appointments': () => ({ body: [APPOINTMENT] }),
      'POST /api/public/barbearia-teste/me/appointments/appt-1/cancel': () => ({ body: { countedAsAbsence: true } }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste/meus-agendamentos')
    await user.click(await screen.findByRole('button', { name: 'Cancelar' }))
    await user.click(await screen.findByRole('button', { name: 'Cancelar agendamento' }))
    expect(await screen.findByText(/conta como falta/)).toBeInTheDocument()
    expect(calls.find((c) => c.path.endsWith('/cancel'))).toBeTruthy()
  })

  it('volta ao pedido de celular quando o token expirou', async () => {
    localStorage.setItem('agenda.customer.barbearia-teste', 'velho')
    mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'GET /api/public/barbearia-teste/me/appointments': () => ({ status: 401, body: { error: 'Não autenticado' } }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste/meus-agendamentos')
    expect(await screen.findByLabelText('Celular')).toBeInTheDocument()
    await waitFor(() => expect(localStorage.getItem('agenda.customer.barbearia-teste')).toBeNull())
  })
})

describe('login do painel', () => {
  it('mostra a mensagem do servidor quando a senha está errada', async () => {
    const user = userEvent.setup()
    mockApi({ 'POST /api/auth/login': () => ({ status: 401, body: { error: 'E-mail ou senha inválidos' } }) })
    renderApp(bookingApp(), '/painel/login')
    await user.type(await screen.findByLabelText('E-mail'), 'dono@teste.com')
    await user.type(screen.getByLabelText('Senha'), 'errada123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha inválidos')
    expect(localStorage.getItem('agenda.staff.token')).toBeNull()
  })

  it('guarda o token ao entrar', async () => {
    const user = userEvent.setup()
    mockApi({ 'POST /api/auth/login': () => ({ body: { token: 'jwt', userId: 'u', tenantId: 't', role: 'OWNER', name: null } }) })
    renderApp(bookingApp(), '/painel/login')
    await user.type(await screen.findByLabelText('E-mail'), 'dono@teste.com')
    await user.type(screen.getByLabelText('Senha'), 'senha-forte-123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => expect(localStorage.getItem('agenda.staff.token')).toBe('jwt'))
  })
})
