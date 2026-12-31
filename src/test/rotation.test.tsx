import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { StaffRole } from '../api/types'
import { AgendaPage } from '../domains/admin/AgendaPage'
import { InactiveCustomers } from '../domains/admin/InactiveCustomers'
import { ReactivationSection } from '../domains/admin/ReactivationSection'
import { RotationPanel } from '../domains/admin/RotationPanel'
import { renderStaff } from './helpers'

const appointment = (id: string, viaRotation: boolean) => ({
  id, status: 'CONFIRMED', startAt: '2020-01-10T13:00:00Z', professionalName: 'Ana', customerName: id,
  customerPhone: '+5515999990000', serviceName: 'Corte', priceCents: 4000, paymentStatus: null, viaRotation,
})

const JOAO = {
  customerId: 'c1', name: 'João', phone: '+5515999990001', neverVisited: false, lastVisitAt: '2026-11-01T15:00:00Z',
  daysSinceLastVisit: 60, customerSince: '2026-01-01T12:00:00Z', completedVisits: 3, totalSpentCents: 9000,
  topService: { serviceId: 's1', serviceName: 'Barba' }, lastContactedAt: null, lastContactedByName: null,
}

const inactive = (...list: object[]) => ({ 'GET /api/customers/inactive': () => ({ body: list }) })

describe('rodízio', () => {
  it('só o agendamento viaRotation ganha o selo', async () => {
    renderStaff('OWNER', <AgendaPage />, { 'GET /api/appointments': () => ({ body: [appointment('a', true), appointment('b', false)] }) })
    expect(await screen.findAllByText('via rodízio')).toHaveLength(1)
  })

  it('mostra a fila na ordem e destaca o próximo', async () => {
    const row = { active: true, eligible: true, entryCredit: 0, pendingHolds: 0, lastTurnAt: null }
    renderStaff('OWNER', <RotationPanel />, {
      'GET /api/rotation': () => ({ body: [
        { ...row, position: 1, professionalId: 'p1', professionalName: 'Ana', turns: 3, next: true },
        { ...row, position: 2, professionalId: 'p2', professionalName: 'Caio', turns: 4, next: false },
      ] }),
    })
    const first = (await screen.findByText('Ana')).closest('li')!
    expect(within(first).getByText('Próximo')).toBeInTheDocument()
    expect(first).toHaveTextContent('3 atendimentos pelo rodízio')
    expect(screen.getAllByText('Próximo')).toHaveLength(1)
  })

  it('erro da fila mostra a mensagem do backend com tentar de novo', async () => {
    renderStaff('PROFESSIONAL', <RotationPanel />, { 'GET /api/rotation': () => ({ status: 403, body: { error: 'Sem permissão para esta ação' } }) })
    expect(await screen.findByText('Sem permissão para esta ação')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })
})

describe('sumidos', () => {
  it('envia filtro e ordenação escolhidos', async () => {
    const user = userEvent.setup()
    const calls = renderStaff('OWNER', <InactiveCustomers />, inactive(JOAO))
    expect(await screen.findByText(/há 60 dias/)).toBeInTheDocument()
    const last = () => calls.filter((c) => c.path.startsWith('/api/customers/inactive')).at(-1)!.path
    expect(last()).toContain('days=45&sort=days&includeNeverVisited=false')
    expect(last()).not.toContain('recontactDays')
    await user.selectOptions(screen.getByLabelText('Sem vir há mais de'), '90')
    await user.selectOptions(screen.getByLabelText('Ordenar por'), 'spent')
    await user.click(screen.getByLabelText('Incluir quem nunca veio'))
    await user.click(screen.getByLabelText('Mostrar contatados há pouco'))
    await waitFor(() => expect(last()).toContain('days=90&sort=spent&includeNeverVisited=true&page=0&size=20&recontactDays=0'))
  })

  it('quem nunca veio tem selo', async () => {
    renderStaff('OWNER', <InactiveCustomers />, inactive({ ...JOAO, neverVisited: true, lastVisitAt: null, daysSinceLastVisit: null, topService: null }))
    expect(await screen.findByText('Nunca veio')).toBeInTheDocument()
    expect(screen.getByText(/Cadastrado em/)).toBeInTheDocument()
  })

  it('marcar contatado chama a API com a observação', async () => {
    const user = userEvent.setup()
    const calls = renderStaff('PROFESSIONAL', <InactiveCustomers />, {
      ...inactive(JOAO),
      'POST /api/customers/c1/reactivation/contact': () => ({ status: 201, body: {} }),
    })
    await user.click(await screen.findByRole('button', { name: 'Marcar contatado' }))
    await user.type(screen.getByLabelText('Observação (opcional)'), 'Chamei')
    await user.click(screen.getByRole('button', { name: 'Registrar contato' }))
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ note: 'Chamei' }))
  })

  it('profissional pode marcar opt-out, e é avisado de que não desfaz', async () => {
    const user = userEvent.setup()
    const calls = renderStaff('PROFESSIONAL', <InactiveCustomers />, {
      ...inactive(JOAO),
      'PUT /api/customers/c1/reactivation/opt-out': () => ({ body: {} }),
    })
    await user.click(await screen.findByRole('button', { name: 'Não chamar mais' }))
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText(/Só o dono ou o gerente pode desfazer/)).toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: 'Não chamar mais' }))
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ optOut: true }))
  })

  it('estado vazio', async () => {
    renderStaff('OWNER', <InactiveCustomers />, inactive())
    expect(await screen.findByText('Ninguém sumido por aqui')).toBeInTheDocument()
  })

  it('erro mostra a mensagem do backend', async () => {
    renderStaff('OWNER', <InactiveCustomers />, { 'GET /api/customers/inactive': () => ({ status: 400, body: { error: "Informe 'days' entre 1 e 3650" } }) })
    expect(await screen.findByText("Informe 'days' entre 1 e 3650")).toBeInTheDocument()
  })
})

describe('desfazer opt-out', () => {
  const routes = {
    'GET /api/customers/c1/reactivation': () => ({ body: { customerId: 'c1', optOut: true, optOutAt: '2027-01-01T12:00:00Z', optOutByName: 'Ana', contacts: [] } }),
    'PUT /api/customers/c1/reactivation/opt-out': () => ({ body: {} }),
  }

  it.each(['OWNER', 'MANAGER'] as StaffRole[])('%s libera, com confirmação', async (role) => {
    const user = userEvent.setup()
    const calls = renderStaff(role, <ReactivationSection customerId="c1" />, routes)
    await user.click(await screen.findByRole('button', { name: 'Liberar contato' }))
    expect(calls.some((c) => c.method === 'PUT')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Confirmar liberação' }))
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ optOut: false }))
  })

  it('PROFESSIONAL não vê a liberação', async () => {
    renderStaff('PROFESSIONAL', <ReactivationSection customerId="c1" />, routes)
    expect(await screen.findByText(/Pediu para não ser chamado/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Liberar contato' })).not.toBeInTheDocument()
  })
})
