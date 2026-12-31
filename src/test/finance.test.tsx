import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { Appointment, StaffRole } from '../api/types'
import { RequireAuth } from '../auth/AuthProvider'
import { AgendaPage } from '../domains/admin/AgendaPage'
import { CustomersPage } from '../domains/admin/CustomersPage'
import { FinancePage } from '../domains/admin/FinancePage'
import { ProfessionalPage } from '../domains/admin/ProfessionalPage'
import { reaisToCents } from '../lib/format'
import { periodRange } from '../lib/time'
import { mockApi, renderApp } from './helpers'

const TENANT = { id: 't1', slug: 'b', name: 'B', timezone: 'America/Sao_Paulo' }

const appointment = (over: Partial<Appointment>): Appointment => ({
  id: 'a1', status: 'CONFIRMED', startAt: '2020-01-10T13:00:00Z', endAt: '2020-01-10T13:30:00Z',
  professionalId: 'p1', professionalName: 'Ana', customerId: 'c1', customerName: 'Bruno', customerPhone: '+5515999990000',
  serviceId: 's1', serviceName: 'Corte', priceCents: 4000, countsAsAbsence: false, source: 'PANEL',
  paymentStatus: null, paidCents: null, paymentMethod: null, ...over,
})

function render(role: StaffRole, page: ReactNode, routes: Parameters<typeof mockApi>[0], path = '/x', pattern = '/x') {
  localStorage.setItem('agenda.staff.token', 'tok')
  const calls = mockApi({
    'GET /api/auth/me': () => ({ body: { userId: 'u1', tenantId: 't1', role, name: 'Zé', email: 'ze@t.com', professionalId: 'p1' } }),
    'GET /api/tenant': () => ({ body: TENANT }),
    'GET /api/professionals': () => ({ body: [] }),
    ...routes,
  })
  renderApp(<Routes><Route path={pattern} element={<RequireAuth>{page}</RequireAuth>} /></Routes>, path)
  return calls
}

const agenda = (...list: Appointment[]) => ({ 'GET /api/appointments': () => ({ body: list }) })
const card = (label: string) => screen.getByText(label).parentElement!

describe('concluir e pagamento', () => {
  it('concluir com pagamento envia centavos inteiros', async () => {
    const user = userEvent.setup()
    const calls = render('PROFESSIONAL', <AgendaPage />, {
      ...agenda(appointment({})),
      'POST /api/appointments/a1/complete': () => ({ body: {} }),
    })
    await user.click(await screen.findByRole('button', { name: 'Concluir' }))
    const dialog = within(screen.getByRole('dialog'))
    const amount = dialog.getByLabelText('Valor pago (R$)')
    expect(amount).toHaveValue('40,00')
    await user.clear(amount)
    await user.type(amount, '45,57')
    await user.selectOptions(dialog.getByLabelText('Forma de pagamento'), 'PIX')
    await user.click(dialog.getByRole('button', { name: 'Confirmar pagamento' }))
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ attended: true, paidCents: 4557, paymentMethod: 'PIX' }))
  })

  it('pendente aparece destacado e confirma pelo PUT', async () => {
    const user = userEvent.setup()
    const calls = render('PROFESSIONAL', <AgendaPage />, {
      ...agenda(appointment({ status: 'COMPLETED', paymentStatus: 'PENDING' })),
      'PUT /api/appointments/a1/payment': () => ({ body: {} }),
    })
    expect(await screen.findByText('Pagamento pendente')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Marcar falta' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmar pagamento' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.selectOptions(dialog.getByLabelText('Forma de pagamento'), 'CASH')
    await user.click(dialog.getByRole('button', { name: 'Confirmar pagamento' }))
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ paidCents: 4000, paymentMethod: 'CASH' }))
  })

  it('recebido conta só o pago; pendente e previsto ficam separados', async () => {
    render('OWNER', <AgendaPage />, agenda(
      appointment({ id: '1', status: 'COMPLETED', paymentStatus: 'PAID', paidCents: 3500, paymentMethod: 'PIX' }),
      appointment({ id: '2', status: 'COMPLETED', paymentStatus: 'PENDING', priceCents: 5000 }),
      appointment({ id: '3', priceCents: 6000 }),
    ))
    await screen.findByText('Recebido hoje')
    expect(card('Recebido hoje')).toHaveTextContent('35,00')
    expect(card('Pendente de confirmação')).toHaveTextContent('50,00')
    expect(card('Previsto (confirmados)')).toHaveTextContent('60,00')
  })

  it.each([['OWNER', 1], ['MANAGER', 1], ['PROFESSIONAL', 0]] as [StaffRole, number][])('%s: corrigir pago aparece %i vez', async (role, times) => {
    render(role, <AgendaPage />, agenda(appointment({ status: 'COMPLETED', paymentStatus: 'PAID', paidCents: 4000, paymentMethod: 'PIX' })))
    expect(await screen.findByText('Pago R$ 40,00 · Pix', { normalizer: (t) => t.replace(/\s/g, ' ') })).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: 'Corrigir pagamento' })).toHaveLength(times)
  })
})

describe('financeiro, ficha e comissão', () => {
  it('financeiro mostra totais e detalhamento', async () => {
    render('OWNER', <FinancePage />, {
      'GET /api/finance/report': () => ({ body: {
        from: '', to: '', professionalId: null, totalReceivedCents: 13000, totalProfessionalCents: 6000, totalHouseCents: 7000,
        paidCount: 2, averageTicketCents: 6500,
        byProfessional: [{ professionalId: 'p1', professionalName: 'Ana', receivedCents: 13000, professionalCents: 6000, houseCents: 7000, paidCount: 2, averageTicketCents: 6500 }],
        byMethod: [{ paymentMethod: 'PIX', receivedCents: 13000, paidCount: 2 }],
      } }),
    })
    await screen.findByText('Ticket médio')
    expect(card('Recebido')).toHaveTextContent('130,00')
    expect(card('Parte da casa')).toHaveTextContent('70,00')
    expect(screen.getByText('Ana')).toBeInTheDocument()
    expect(screen.getByText('Pix')).toBeInTheDocument()
  })

  it('ficha mostra gasto e histórico', async () => {
    const user = userEvent.setup()
    render('OWNER', <CustomersPage />, {
      'GET /api/customers': () => ({ body: [{ id: 'c1', name: 'Bruno', phone: '+5515999990000', absenceCount: 0, absenceLevel: 'NUNCA_FALTA', blocked: false }] }),
      'GET /api/customers/c1/summary': () => ({ body: { customerId: 'c1', completedVisits: 3, paidVisits: 2, pendingConfirmationVisits: 1, noShows: 0, lastVisitAt: '2027-01-12T15:00:00Z', totalSpentCents: 8501, averageTicketCents: 4251, topServices: [{ serviceId: 's1', serviceName: 'Barba', count: 2 }] } }),
      'GET /api/customers/c1/appointments': () => ({ body: [appointment({ status: 'COMPLETED', paymentStatus: 'PAID', paidCents: 4200, paymentMethod: 'CASH' })] }),
    })
    await user.click(await screen.findByRole('button', { name: 'Ver ficha' }))
    await screen.findByText('Total gasto')
    expect(card('Total gasto')).toHaveTextContent('85,01')
    expect(screen.getByText('Barba (2)')).toBeInTheDocument()
    expect(await screen.findByText(/Pago.*42,00.*Dinheiro/)).toBeInTheDocument()
  })

  const professional = { id: 'p1', userId: 'u9', displayName: 'Ana', email: null, bufferMin: 0, slotStepMin: 30, active: true, commissionPercent: 0 }
  const profile = async (role: StaffRole) => {
    const user = userEvent.setup()
    const calls = render(role, <ProfessionalPage />, {
      'GET /api/professionals/p1': () => ({ body: professional }),
      'GET /api/professionals/p1/work-windows': () => ({ body: [] }),
      'GET /api/tenant/business-hours': () => ({ body: [] }),
      'PUT /api/professionals/p1/commission': () => ({ body: professional }),
    }, '/x/p1', '/x/:id')
    await user.click(await screen.findByRole('tab', { name: 'Perfil' }))
    await screen.findByRole('button', { name: 'Salvar perfil' })
    return { user, calls }
  }

  it('dono vê o aviso de 0% e salva o percentual', async () => {
    const { user, calls } = await profile('OWNER')
    expect(screen.getByText(/100% para a casa/)).toBeInTheDocument()
    const input = screen.getByLabelText('Percentual do profissional (%)')
    await user.clear(input)
    await user.type(input, '33,33')
    await user.click(screen.getByRole('button', { name: 'Salvar comissão' }))
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ commissionPercent: 33.33 }))
  })

  it.each(['MANAGER', 'PROFESSIONAL'] as StaffRole[])('%s não edita comissão', async (role) => {
    await profile(role)
    expect(screen.queryByRole('button', { name: 'Salvar comissão' })).not.toBeInTheDocument()
  })
})

describe('contas', () => {
  it.each([['40', 4000], ['40,5', 4050], ['40.5', 4050], ['1.000', 100000], ['R$ 1.234,50', 123450], ['0', 0], ['abc', null]])(
    'reaisToCents(%s)', (text, cents) => expect(reaisToCents(text)).toBe(cents),
  )

  it('período: semana de segunda a domingo e mês inteiro', () => {
    expect(periodRange('week', '2027-01-10')).toEqual({ from: '2027-01-04', to: '2027-01-10' })
    expect(periodRange('month', '2028-02-15')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
})
