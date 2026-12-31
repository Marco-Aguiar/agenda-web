import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { PendingPayment, StaffRole } from '../api/types'
import { FinancePage } from '../domains/admin/FinancePage'
import { ReactivationSection } from '../domains/admin/ReactivationSection'
import { renderStaff } from './helpers'

const item = (over: Partial<PendingPayment>): PendingPayment => ({
  appointmentId: 'a1', startAt: '2026-11-02T15:00:00Z', customerId: 'c1', customerName: 'João', customerPhone: '+5511999990000',
  serviceId: 's1', serviceName: 'Corte', professionalId: 'p1', professionalName: 'Ana', priceCents: 5000, daysPending: 58, ...over,
})
const OLD = item({})
const NEW = item({ appointmentId: 'a2', customerName: 'Maria', startAt: '2026-12-29T15:00:00Z', priceCents: 3000, daysPending: 1 })
const REPORT = { from: '', to: '', professionalId: null, totalReceivedCents: 0, totalProfessionalCents: 0, totalHouseCents: 0, paidCount: 0, averageTicketCents: 0, byProfessional: [], byMethod: [] }

/** Backend falso: resolver um atendimento tira ele dos pendentes. */
function backend(initial = [OLD, NEW]) {
  let items = initial
  const resolve = (id: string) => () => { items = items.filter((i) => i.appointmentId !== id); return { body: {} } }
  return {
    'GET /api/finance/report': () => ({ body: REPORT }),
    'GET /api/finance/pending-payments': () => ({ body: { items, page: 0, size: 20, totalCount: items.length, totalPriceCents: items.reduce((s, i) => s + i.priceCents, 0) } }),
    'GET /api/professionals': () => ({ body: [{ id: 'p1', displayName: 'Ana' }, { id: 'p2', displayName: 'Beto' }] }),
    'PUT /api/appointments/a1/payment': resolve('a1'),
    'POST /api/appointments/a1/no-show': resolve('a1'),
  }
}

const card = (label: string) => screen.getByText(label).parentElement!
const money = (el: HTMLElement) => el.textContent!.replace(/\s/g, ' ')

async function open(role: StaffRole, routes: Parameters<typeof renderStaff>[2] = backend()) {
  const user = userEvent.setup()
  const calls = renderStaff(role, <FinancePage />, routes)
  await user.click(await screen.findByRole('tab', { name: /Pendentes/ }))
  return { user, calls }
}

describe('pagamentos pendentes', () => {
  it('lista do mais antigo primeiro, com total e soma que não é receita', async () => {
    await open('OWNER')
    const rows = await screen.findAllByRole('listitem')
    expect(rows.map((r) => within(r).getByRole('heading').textContent)).toEqual(['João', 'Maria'])
    expect(rows[0]).toHaveTextContent('02/11/2026')
    expect(rows[0]).toHaveTextContent('Corte com Ana')
    expect(rows[0]).toHaveTextContent('(11) 99999-0000')
    expect(rows[0]).toHaveTextContent('há 58 dias')
    expect(rows[1]).toHaveTextContent('há 1 dia')
    expect(card('Atendimentos pendentes')).toHaveTextContent('2')
    expect(money(card('Soma dos preços'))).toContain('R$ 80,00')
    expect(screen.getByText(/não é receita/i)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Pendentes (2)' })).toBeInTheDocument()
  })

  it('confirmar pagamento resolve, remove e atualiza os totais', async () => {
    const { user, calls } = await open('PROFESSIONAL')
    await user.click((await screen.findAllByRole('button', { name: 'Confirmar pagamento' }))[0])
    const dialog = within(screen.getByRole('dialog'))
    await user.selectOptions(dialog.getByLabelText('Forma de pagamento'), 'PIX')
    await user.click(dialog.getByRole('button', { name: 'Confirmar pagamento' }))
    await waitFor(() => expect(screen.queryByText('João')).not.toBeInTheDocument())
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ paidCents: 5000, paymentMethod: 'PIX' })
    expect(money(card('Soma dos preços'))).toContain('R$ 30,00')
  })

  it('marcar falta pede confirmação, resolve e remove', async () => {
    const { user, calls } = await open('MANAGER')
    await user.click((await screen.findAllByRole('button', { name: 'Marcar falta' }))[0])
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Registrar falta' }))
    await waitFor(() => expect(screen.queryByText('João')).not.toBeInTheDocument())
    expect(calls.some((c) => c.method === 'POST' && c.path === '/api/appointments/a1/no-show')).toBe(true)
    expect(card('Atendimentos pendentes')).toHaveTextContent('1')
  })

  it('dono filtra por profissional', async () => {
    const { user, calls } = await open('OWNER')
    await screen.findByRole('option', { name: 'Beto' })
    await user.selectOptions(screen.getByLabelText('Profissional'), 'p2')
    await waitFor(() => expect(calls.some((c) => c.path.includes('pending-payments') && c.path.includes('professionalId=p2'))).toBe(true))
  })

  it('profissional não filtra outro', async () => {
    const { calls } = await open('PROFESSIONAL')
    await screen.findByText('João')
    expect(screen.queryByLabelText('Profissional')).not.toBeInTheDocument()
    expect(calls.every((c) => !c.path.includes('professionalId'))).toBe(true)
  })

  it('carrega mais páginas', async () => {
    const { user, calls } = await open('OWNER', {
      ...backend(),
      'GET /api/finance/pending-payments': (url) => {
        const page = Number(url.searchParams.get('page'))
        return { body: { items: [page === 0 ? OLD : NEW], page, size: 1, totalCount: 2, totalPriceCents: 8000 } }
      },
    })
    await user.click(await screen.findByRole('button', { name: 'Carregar mais' }))
    expect(await screen.findByText('Maria')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument()
    expect(calls.some((c) => c.path.includes('page=1'))).toBe(true)
  })

  it('vazio: avisa e não põe contador na aba', async () => {
    await open('OWNER', backend([]))
    expect(await screen.findByText('Nenhum pagamento pendente')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Pendentes' })).toBeInTheDocument()
  })

  it('erro mostra a mensagem e tenta de novo', async () => {
    let fail = true
    const ok = backend()
    const { user } = await open('OWNER', {
      ...ok,
      'GET /api/finance/pending-payments': () => (fail ? { status: 500, body: { error: 'Erro interno' } } : ok['GET /api/finance/pending-payments']()),
    })
    expect(await screen.findByText('Erro interno')).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByText('João')).toBeInTheDocument()
  })
})

describe('opt-out na ficha', () => {
  const status = (optOut: boolean) => ({
    customerId: 'c1', optOut, optOutAt: optOut ? '2027-01-01T12:00:00Z' : null, optOutByName: optOut ? 'Bia' : null,
    lastContactAt: '2026-12-20T15:00:00Z', contacts: [],
  })

  function record(role: StaffRole) {
    let optOut = false
    const user = userEvent.setup()
    const calls = renderStaff(role, <ReactivationSection customerId="c1" />, {
      'GET /api/customers/c1/reactivation': () => ({ body: status(optOut) }),
      'PUT /api/customers/c1/reactivation/opt-out': () => { optOut = true; return { body: status(optOut) } },
    })
    return { user, calls }
  }

  it.each(['OWNER', 'MANAGER', 'PROFESSIONAL'] as StaffRole[])('%s marca "não chamar mais" com confirmação', async (role) => {
    const { user, calls } = record(role)
    expect(await screen.findByText('Último contato em 20/12/2026')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Não chamar mais' }))
    expect(calls.some((c) => c.method === 'PUT')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Confirmar: não chamar mais' }))
    expect(await screen.findByText(/Pediu para não ser chamado.*por Bia/)).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ optOut: true })
    expect(screen.queryByRole('button', { name: 'Liberar contato' }) !== null).toBe(role !== 'PROFESSIONAL')
  })
})
