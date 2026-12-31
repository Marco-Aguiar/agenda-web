import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { customerApi, HISTORY_PAGE_SIZE } from '../../api/staff'
import type { Customer } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { ErrorNote, Spinner } from '../../components/ui/feedback'
import { money } from '../../lib/format'
import { dateOf, dayMonthYear, timeOf } from '../../lib/time'
import { PAYMENT_METHODS, STATUS } from './labels'
import { CustomerPrivacy } from './CustomerPrivacy'
import { ReactivationSection } from './ReactivationSection'

export function CustomerRecord({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const { me, tenant } = useAuth()
  const tz = tenant.timezone
  const summary = useQuery({ queryKey: ['customer', me.tenantId, customer.id, 'summary'], queryFn: () => customerApi.summary(customer.id) })
  const history = useInfiniteQuery({
    queryKey: ['customer', me.tenantId, customer.id, 'history'],
    queryFn: ({ pageParam }) => customerApi.history(customer.id, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, _pages, lastPageParam) => (lastPage.length === HISTORY_PAGE_SIZE ? lastPageParam + 1 : undefined),
  })
  const s = summary.data
  const day = (iso: string) => dayMonthYear(dateOf(iso, tz))

  return (
    <Modal open title={customer.name} onClose={onClose}>
      {summary.isPending && <Spinner />}
      {summary.isError && <ErrorNote error={summary.error} onRetry={() => summary.refetch()} />}
      {s && (
        <>
          <dl className="grid grid-cols-2 gap-2">
            {[
              ['Visitas concluídas', String(s.completedVisits)],
              ['Faltas', String(s.noShows)],
              ['Última visita', s.lastVisitAt ? day(s.lastVisitAt) : 'Nenhuma'],
              ['Total gasto', money(s.totalSpentCents)],
              ['Ticket médio', money(s.averageTicketCents)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-line p-3">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="text-lg font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          {s.pendingConfirmationVisits > 0 && (
            <p className="mt-2 text-sm text-muted">{s.pendingConfirmationVisits} atendimento(s) aguardando confirmação de pagamento, fora do total gasto.</p>
          )}
          {customer.absenceCount > s.noShows && (
            <p className="mt-2 text-sm text-muted">O total de faltas da lista também conta cancelamento ou remarcação fora do prazo.</p>
          )}
          {s.topServices.length > 0 && (
            <>
              <h3 className="mt-4 font-bold">Serviços mais feitos</h3>
              <ul className="text-[15px]">
                {s.topServices.map((t) => <li key={t.serviceId}>{t.serviceName} ({t.count})</li>)}
              </ul>
            </>
          )}
        </>
      )}

      <ReactivationSection customerId={customer.id} />
      <CustomerPrivacy customer={customer} />

      <h3 className="mb-1 mt-4 font-bold">Histórico</h3>
      {history.isPending && <Spinner />}
      {history.isError && <ErrorNote error={history.error} onRetry={() => history.refetch()} />}
      {history.data && (history.data.pages[0].length === 0 ? (
        <p className="text-sm text-muted">Nenhum atendimento.</p>
      ) : (
        <ul className="divide-y divide-line">
          {history.data.pages.flat().map((a) => (
            <li key={a.id} className="py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{day(a.startAt)} às {timeOf(a.startAt, tz)}</p>
                <Badge tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Badge>
              </div>
              <p className="text-sm text-muted">{a.serviceName} com {a.professionalName}</p>
              {a.paymentStatus === 'PAID' && a.paidCents !== null && a.paymentMethod && (
                <p className="text-sm">Pago {money(a.paidCents)} · {PAYMENT_METHODS[a.paymentMethod]}</p>
              )}
              {a.paymentStatus === 'PENDING' && <p className="text-sm text-muted">Pagamento pendente</p>}
            </li>
          ))}
        </ul>
      ))}
      {history.hasNextPage && (
        <Button variant="secondary" full className="mt-2" loading={history.isFetchingNextPage} onClick={() => history.fetchNextPage()}>Carregar mais</Button>
      )}
    </Modal>
  )
}
