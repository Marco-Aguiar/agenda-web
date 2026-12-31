import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { financeApi, professionalApi } from '../../api/staff'
import { useAuth } from '../../auth/AuthProvider'
import { usePermission } from '../../auth/usePermission'
import { SelectField, TextField } from '../../components/ui/Field'
import { EmptyState, ErrorNote, PageHeader, Spinner } from '../../components/ui/feedback'
import { Tabs } from '../../components/ui/Tabs'
import { money } from '../../lib/format'
import { periodRange, todayIn } from '../../lib/time'
import type { Period } from '../../lib/time'
import { PAYMENT_METHODS } from './labels'
import { PendingPayments } from './PendingPayments'

export function FinancePage() {
  const { me, tenant } = useAuth()
  const { can } = usePermission()
  const tenantId = me.tenantId
  const today = todayIn(tenant.timezone)
  const [period, setPeriod] = useState<Period | 'custom'>('today')
  const [custom, setCustom] = useState({ from: today, to: today })
  const [professionalId, setProfessionalId] = useState('')
  const [view, setView] = useState<'received' | 'pending'>('received')
  const { from, to } = period === 'custom' ? custom : periodRange(period, today)

  const professionals = useQuery({ queryKey: ['professionals', tenantId], queryFn: professionalApi.list, enabled: can('panel:manage') })
  const report = useQuery({
    queryKey: ['finance', tenantId, from, to, professionalId],
    queryFn: () => financeApi.report(from, to, professionalId || undefined),
    enabled: view === 'received' && !!from && !!to,
  })
  // só para o contador na aba: sem filtro, um item basta
  const pending = useQuery({ queryKey: ['finance', tenantId, 'pending', 'count'], queryFn: () => financeApi.pendingPayments({ size: 1 }) })
  const pendingCount = pending.data?.totalCount
  const data = report.data

  return (
    <>
      <PageHeader title="Financeiro" subtitle={
        view === 'pending' ? 'Atendimentos concluídos que ainda não têm pagamento confirmado.'
          : can('panel:manage') ? 'Só entram pagamentos confirmados.' : 'Seus atendimentos com pagamento confirmado.'
      } />
      <Tabs<'received' | 'pending'> active={view} onChange={setView} tabs={[
        { id: 'received', label: 'Recebimentos' }, { id: 'pending', label: pendingCount ? `Pendentes (${pendingCount})` : 'Pendentes' },
      ]} />
      {view === 'received' && (
        <Tabs<Period | 'custom'> active={period} onChange={setPeriod} tabs={[
          { id: 'today', label: 'Hoje' }, { id: 'week', label: 'Esta semana' }, { id: 'month', label: 'Este mês' }, { id: 'custom', label: 'Personalizado' },
        ]} />
      )}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {view === 'received' && period === 'custom' && (
          <>
            <TextField label="De" type="date" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
            <TextField label="Até" type="date" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
          </>
        )}
        {can('panel:manage') && (
          <SelectField label="Profissional" value={professionalId} onChange={(e) => setProfessionalId(e.target.value)}>
            <option value="">Todos</option>
            {(professionals.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}
          </SelectField>
        )}
      </div>

      {view === 'pending' && <PendingPayments professionalId={professionalId} />}
      {view === 'received' && report.isLoading && <Spinner />}
      {view === 'received' && report.isError && <ErrorNote error={report.error} onRetry={() => report.refetch()} />}
      {view === 'received' && data && (data.paidCount === 0 ? (
        <EmptyState title="Nenhum pagamento neste período">Confirme o pagamento dos atendimentos na agenda para eles aparecerem aqui.</EmptyState>
      ) : (
        <>
          <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              ['Recebido', money(data.totalReceivedCents)],
              ['Parte profissionais', money(data.totalProfessionalCents)],
              ['Parte da casa', money(data.totalHouseCents)],
              ['Atendimentos pagos', String(data.paidCount)],
              ['Ticket médio', money(data.averageTicketCents)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-line bg-surface p-3">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="font-display text-2xl font-extrabold">{value}</dd>
              </div>
            ))}
          </dl>

          {/* Linhas empilhadas em vez de <table>: cabem na tela do celular sem rolagem lateral. */}
          <section className="mb-6">
            <h2 className="mb-2 text-lg font-bold">Por profissional</h2>
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {data.byProfessional.map((p) => (
                <li key={p.professionalId} className="p-3">
                  <div className="flex justify-between gap-3 font-bold">
                    <span className="min-w-0 truncate">{p.professionalName}</span>
                    <span>{money(p.receivedCents)}</span>
                  </div>
                  <p className="text-sm text-muted">Profissional {money(p.professionalCents)} · Casa {money(p.houseCents)}</p>
                  <p className="text-sm text-muted">{p.paidCount} pago(s) · ticket {money(p.averageTicketCents)}</p>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="mb-2 text-lg font-bold">Por forma de pagamento</h2>
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {data.byMethod.map((m) => (
                <li key={m.paymentMethod} className="flex justify-between gap-3 p-3">
                  <span>{PAYMENT_METHODS[m.paymentMethod]} <span className="text-sm text-muted">({m.paidCount})</span></span>
                  <span className="font-bold">{money(m.receivedCents)}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      ))}
    </>
  )
}
