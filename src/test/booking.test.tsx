import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { BookingPage } from '../domains/public/BookingPage'
import { ManagePage } from '../domains/public/ManagePage'
import { PublicShell } from '../domains/public/PublicShell'
import { LoginPage } from '../domains/admin/AuthPages'
import { addDays, todayIn } from '../lib/time'
import { mockApi, renderApp } from './helpers'

const INFO = {
  name: 'Barbearia Teste', slug: 'barbearia-teste', logoUrl: null, primaryColor: '#1F2937', secondaryColor: '#F59E0B',
  address: 'Rua das Flores, 100', phone: '(15) 3333-4444', timezone: 'America/Sao_Paulo', hours: [], bookingEnabled: true,
  items: [{ id: 'item-corte', name: 'Corte', kind: 'SERVICE', parts: [], minPriceCents: 4000 }],
  professionals: [{ id: 'pro-joao', displayName: 'João Barbeiro', offers: [{ itemId: 'item-corte', durationMin: 30, priceCents: 4000 }] }],
}
const SLOT = { startAt: '2030-01-15T13:30:00Z' }
const calendar = (...slots: [string, string][]) => () => ({ body: {
  timezone: 'America/Sao_Paulo', from: '2030-01-15',
  days: [{ date: '2030-01-15', slots: slots.map(([time, status]) => ({ time, status, startAt: SLOT.startAt })) }],
} })
const FREE = calendar(['10:30', 'FREE'])
const CAL = 'GET /api/public/barbearia-teste/availability/calendar'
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

const ME = { body: { customerId: 'c1', name: 'Maria' } }
const ANON = { status: 401, body: { error: 'Não autenticado' } }

afterEach(() => vi.unstubAllGlobals())

describe('agendamento pelo link público', () => {
  it('caminho completo: serviço, profissional, horário, dados, código e confirmação', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      [CAL]: FREE,
      'POST /api/public/barbearia-teste/appointments': () => ({
        status: 201, body: { appointmentId: 'appt-1', professionalId: 'pro-joao', startAt: SLOT.startAt, holdExpiresAt: new Date(Date.now() + 10 * 60_000).toISOString() },
      }),
      'POST /api/public/barbearia-teste/appointments/appt-1/confirm': () => ({ body: { token: 'token-do-cliente', appointment: APPOINTMENT } }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste')

    await user.click(await screen.findByRole('button', { name: /Corte/ }))
    await user.click(await screen.findByRole('button', { name: /João Barbeiro/ }))
    await user.click(await screen.findByRole('button', { name: '10:30, livre' }))

    await user.type(await screen.findByLabelText('Nome'), 'Maria Cliente')
    await user.type(screen.getByLabelText('E-mail'), 'maria@teste.com')
    await user.type(screen.getByLabelText(/Celular/), '15999990003')
    await user.click(await screen.findByLabelText(/Concordo em receber/))
    await user.click(screen.getByRole('button', { name: /Reservar/ }))

    expect(await screen.findByText('Digite o código')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Código de 6/), '123456')
    await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }))

    expect(await screen.findByText('Agendamento confirmado!')).toBeInTheDocument()
    expect(localStorage.length).toBe(0)
    expect(calls.every((c) => !c.headers.has('Authorization') && c.credentials === 'same-origin')).toBe(true)

    const hold = calls.find((c) => c.method === 'POST' && c.path.endsWith('/appointments'))!
    expect(hold.body).toMatchObject({ itemId: 'item-corte', professionalId: 'pro-joao', at: '2030-01-15T10:30', name: 'Maria Cliente', phone: '(15) 99999-0003' })
    const availability = calls.find((c) => c.path.includes('/availability/calendar'))!
    expect(availability.path).toContain('professionalId=pro-joao')
  })

  it('"qualquer profissional" não envia professionalId na busca', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      [CAL]: FREE,
    })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await user.click(await screen.findByRole('button', { name: /Corte/ }))
    await user.click(await screen.findByRole('button', { name: /Qualquer profissional/ }))
    await screen.findByRole('button', { name: '10:30, livre' })
    expect(calls.find((c) => c.path.includes('/availability/calendar'))!.path).not.toContain('professionalId')
  })

  it('"qualquer profissional" reserva sem professionalId, para o rodízio decidir', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      [CAL]: FREE,
      'POST /api/public/barbearia-teste/appointments': () => ({
        status: 201, body: { appointmentId: 'appt-1', professionalId: 'pro-joao', startAt: SLOT.startAt, holdExpiresAt: new Date(Date.now() + 10 * 60_000).toISOString() },
      }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await user.click(await screen.findByRole('button', { name: /Corte/ }))
    await user.click(await screen.findByRole('button', { name: /Qualquer profissional/ }))
    await user.click(await screen.findByRole('button', { name: '10:30, livre' }))
    // sem preferência, nenhum nome antes da reserva
    expect(screen.queryByText(/João Barbeiro/)).not.toBeInTheDocument()
    await user.type(await screen.findByLabelText('Nome'), 'Maria Cliente')
    await user.type(screen.getByLabelText('E-mail'), 'maria@teste.com')
    await user.type(screen.getByLabelText(/Celular/), '15999990003')
    await user.click(await screen.findByLabelText(/Concordo em receber/))
    await user.click(screen.getByRole('button', { name: /Reservar/ }))
    await screen.findByText('Digite o código')
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ professionalId: null })
  })

  it('volta para a escolha de horário quando alguém ocupou o horário antes', async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      [CAL]: FREE,
      'POST /api/public/barbearia-teste/appointments': () => ({ status: 409, body: { error: 'Esse horário acabou de ser ocupado. Escolha outro' } }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await user.click(await screen.findByRole('button', { name: /Corte/ }))
    await user.click(await screen.findByRole('button', { name: /Qualquer profissional/ }))
    await user.click(await screen.findByRole('button', { name: '10:30, livre' }))
    await user.type(await screen.findByLabelText('Nome'), 'Maria')
    await user.type(screen.getByLabelText('E-mail'), 'maria@teste.com')
    await user.type(screen.getByLabelText(/Celular/), '15999990003')
    await user.click(await screen.findByLabelText(/Concordo em receber/))
    await user.click(screen.getByRole('button', { name: /Reservar/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('acabou de ser ocupado')
    expect(screen.getByText('Quando?')).toBeInTheDocument()
  })

  it('valida os dados antes de enviar', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      [CAL]: FREE,
    })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await user.click(await screen.findByRole('button', { name: /Corte/ }))
    await user.click(await screen.findByRole('button', { name: /Qualquer profissional/ }))
    await user.click(await screen.findByRole('button', { name: '10:30, livre' }))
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
    let identified = false
    const calls = mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'GET /api/public/barbearia-teste/me': () => (identified ? ME : ANON),
      'POST /api/public/barbearia-teste/me/code': () => ({ body: { sent: true } }),
      'POST /api/public/barbearia-teste/me/token': () => { identified = true; return { body: { token: 'tok' } } },
      'POST /api/public/barbearia-teste/me/logout': () => { identified = false; return { status: 204 } },
      'GET /api/public/barbearia-teste/me/appointments': () => ({ body: [APPOINTMENT] }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste/meus-agendamentos')
    await user.type(await screen.findByLabelText('Celular'), '15999990003')
    await user.click(screen.getByRole('button', { name: 'Enviar código' }))
    await user.type(await screen.findByLabelText(/Código de 6/), '654321')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Corte')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remarcar' })).toBeInTheDocument()
    expect(localStorage.length).toBe(0)

    await user.click(screen.getByRole('button', { name: 'Sair desta área' }))
    expect(await screen.findByLabelText('Celular')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST' && c.path.endsWith('/me/logout'))).toBe(true)
    expect(calls.every((c) => !c.headers.has('Authorization'))).toBe(true)
  })

  it('cancela com confirmação e avisa quando conta como falta', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'GET /api/public/barbearia-teste/me': () => ME,
      'GET /api/public/barbearia-teste/me/appointments': () => ({ body: [APPOINTMENT] }),
      'POST /api/public/barbearia-teste/me/appointments/appt-1/cancel': () => ({ body: { countedAsAbsence: true } }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste/meus-agendamentos')
    await user.click(await screen.findByRole('button', { name: 'Cancelar' }))
    await user.click(await screen.findByRole('button', { name: 'Cancelar agendamento' }))
    expect(await screen.findByText(/conta como falta/)).toBeInTheDocument()
    expect(calls.find((c) => c.path.endsWith('/cancel'))).toBeTruthy()
  })

  it('volta ao pedido de celular quando a sessão expirou', async () => {
    mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'GET /api/public/barbearia-teste/me': () => ME,
      'GET /api/public/barbearia-teste/me/appointments': () => ({ status: 401, body: { error: 'Não autenticado' } }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste/meus-agendamentos')
    expect(await screen.findByLabelText('Celular')).toBeInTheDocument()
  })
})

describe('cliente já identificado', () => {
  const CONFIRMED = { status: 201, body: { appointmentId: 'appt-1', professionalId: 'pro-joao', startAt: SLOT.startAt, holdExpiresAt: null, confirmed: true, customerToken: 'tok' } }

  async function pickSlot(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: /Corte/ }))
    await user.click(await screen.findByRole('button', { name: /Qualquer profissional/ }))
    await user.click(await screen.findByRole('button', { name: '10:30, livre' }))
  }

  it('reserva direto, sem pedir dados nem código', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'GET /api/public/barbearia-teste/me': () => ME,
      [CAL]: FREE,
      'POST /api/public/barbearia-teste/appointments': () => CONFIRMED,
    })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await pickSlot(user)
    expect(await screen.findByText('Agendamento confirmado!')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')!.body).not.toHaveProperty('name')
    expect(localStorage.length).toBe(0)
  })

  it('reserva pelo formulário que já volta confirmada não pede código', async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'GET /api/public/barbearia-teste/me': () => ANON,
      [CAL]: FREE,
      'POST /api/public/barbearia-teste/appointments': () => CONFIRMED,
    })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await pickSlot(user)
    await user.type(await screen.findByLabelText('Nome'), 'Maria Cliente')
    await user.type(screen.getByLabelText('E-mail'), 'maria@teste.com')
    await user.type(screen.getByLabelText(/Celular/), '15999990003')
    await user.click(await screen.findByLabelText(/Concordo em receber/))
    await user.click(screen.getByRole('button', { name: /Reservar/ }))
    expect(await screen.findByText('Agendamento confirmado!')).toBeInTheDocument()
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

  it('entra sem guardar token nem enviar Authorization', async () => {
    const user = userEvent.setup()
    const calls = mockApi({ 'POST /api/auth/login': () => ({ body: { token: 'jwt', userId: 'u', tenantId: 't', role: 'OWNER', name: null } }) })
    renderApp(bookingApp(), '/painel/login')
    await user.type(await screen.findByLabelText('E-mail'), 'dono@teste.com')
    await user.type(screen.getByLabelText('Senha'), 'senha-forte-123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => expect(calls.some((c) => c.path === '/api/auth/login')).toBe(true))
    await waitFor(() => expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument())
    expect(localStorage.length).toBe(0)
    expect(calls.every((c) => !c.headers.has('Authorization') && c.credentials === 'same-origin')).toBe(true)
  })
})

describe('calendário de disponibilidade', () => {
  const INFO2 = {
    ...INFO,
    items: [...INFO.items, { id: 'item-barba', name: 'Barba', kind: 'SERVICE', parts: [], minPriceCents: 3000 }],
    professionals: ['joao', 'ana'].map((n) => ({
      id: `pro-${n}`, displayName: n === 'joao' ? 'João Barbeiro' : 'Ana',
      offers: [{ itemId: 'item-corte', durationMin: 30, priceCents: 4000 }, { itemId: 'item-barba', durationMin: 30, priceCents: 3000 }],
    })),
  }
  const ALL = calendar(['09:00', 'FREE'], ['09:30', 'BOOKED'], ['10:00', 'PENDING'], ['10:30', 'UNAVAILABLE'])

  async function open(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: /Corte/ }))
    await user.click(await screen.findByRole('button', { name: /João Barbeiro/ }))
  }

  it('mostra os 4 status com texto e só o livre avança', async () => {
    const user = userEvent.setup()
    mockApi({ 'GET /api/public/barbearia-teste': () => ({ body: INFO2 }), [CAL]: ALL })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await open(user)
    for (const name of ['09:30, ocupado', '10:00, aguardando confirmação', '10:30, indisponível']) {
      const slot = await screen.findByRole('button', { name })
      expect(slot).toBeDisabled()
      await user.click(slot)
    }
    expect(screen.queryByLabelText('Nome')).not.toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Legenda' })).toHaveTextContent('LivreOcupadoAguardando confirmaçãoIndisponível')
    await user.click(screen.getByRole('button', { name: '09:00, livre' }))
    expect(await screen.findByLabelText('Nome')).toBeInTheDocument()
  })

  it('trocar profissional e serviço recarrega o calendário', async () => {
    const user = userEvent.setup()
    const calls = mockApi({ 'GET /api/public/barbearia-teste': () => ({ body: INFO2 }), [CAL]: ALL })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await open(user)
    await screen.findByRole('button', { name: '09:00, livre' })
    await user.click(screen.getByRole('button', { name: 'João Barbeiro' }))
    await user.click(await screen.findByRole('button', { name: /Ana/ }))
    await screen.findByRole('button', { name: '09:00, livre' })
    await user.click(screen.getByRole('button', { name: 'Corte' }))
    await user.click(await screen.findByRole('button', { name: /^Barba/ }))
    await user.click(await screen.findByRole('button', { name: /Ana/ }))
    await screen.findByRole('button', { name: '09:00, livre' })
    const searches = calls.filter((c) => c.path.includes('/calendar')).map((c) => c.path)
    expect(searches).toHaveLength(3)
    expect(searches[0]).toMatch(/itemId=item-corte&professionalId=pro-joao&from=\d{4}-\d\d-\d\d&days=14/)
    expect(searches[1]).toContain('itemId=item-corte&professionalId=pro-ana')
    expect(searches[2]).toContain('itemId=item-barba&professionalId=pro-ana')
  })

  it('horário que acabou de fechar: volta ao calendário atualizado', async () => {
    const user = userEvent.setup()
    let taken = false
    mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      'GET /api/public/barbearia-teste/me': () => ME,
      [CAL]: () => calendar(['10:30', taken ? 'BOOKED' : 'FREE'])(),
      'POST /api/public/barbearia-teste/appointments': () => { taken = true; return { status: 409, body: { error: 'Ocupado' } } },
    })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await open(user)
    await user.click(await screen.findByRole('button', { name: '10:30, livre' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('não está mais disponível')
    expect(await screen.findByRole('button', { name: '10:30, ocupado' })).toBeDisabled()
    expect(screen.getByText(/Nenhum horário livre neste período/)).toBeInTheDocument()
  })

  it('sem expediente nos dias e erro da API ficam claros', async () => {
    const user = userEvent.setup()
    let fail = true
    mockApi({
      'GET /api/public/barbearia-teste': () => ({ body: INFO }),
      [CAL]: () => (fail ? { status: 500, body: { error: 'Falhou' } } : calendar()()),
    })
    renderApp(bookingApp(), '/b/barbearia-teste')
    await open(user)
    expect(await screen.findByText('Falhou')).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByText('Não há horários de atendimento nestes dias.')).toBeInTheDocument()
  })
})

describe('link ainda não liberado', () => {
  const LOCKED = () => ({ body: { ...INFO, bookingEnabled: false } })

  it('não mostra serviços, formulário nem botão de agendar', async () => {
    mockApi({ 'GET /api/public/barbearia-teste': LOCKED })
    renderApp(bookingApp(), '/b/barbearia-teste')
    expect(await screen.findByText('Agendamento online ainda não liberado')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ver meus agendamentos' })).not.toBeInTheDocument()
  })

  it('sem sessão, a área do cliente não oferece pedir código', async () => {
    mockApi({ 'GET /api/public/barbearia-teste': LOCKED, 'GET /api/public/barbearia-teste/me': () => ANON })
    renderApp(bookingApp(), '/b/barbearia-teste/meus-agendamentos')
    expect(await screen.findByText(/não é possível enviar um código/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Celular')).not.toBeInTheDocument()
  })

  it('cliente identificado ainda remarca, informando dia e hora', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/public/barbearia-teste': LOCKED,
      'GET /api/public/barbearia-teste/me': () => ME,
      'GET /api/public/barbearia-teste/me/appointments': () => ({ body: [APPOINTMENT] }),
      'POST /api/public/barbearia-teste/me/appointments/appt-1/reschedule': () => ({ body: APPOINTMENT }),
    })
    renderApp(bookingApp(), '/b/barbearia-teste/meus-agendamentos')
    await user.click(await screen.findByRole('button', { name: 'Remarcar' }))
    const day = addDays(todayIn('America/Sao_Paulo'), 5)
    fireEvent.change(screen.getByLabelText('Novo dia'), { target: { value: day } })
    fireEvent.change(screen.getByLabelText('Novo horário'), { target: { value: '14:00' } })
    await user.click(screen.getByRole('button', { name: 'Remarcar para este horário' }))
    expect(await screen.findByText('Agendamento remarcado.')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ at: `${day}T14:00`, professionalId: 'pro-joao' })
    expect(calls.some((c) => c.path.includes('/availability'))).toBe(false)
  })
})
