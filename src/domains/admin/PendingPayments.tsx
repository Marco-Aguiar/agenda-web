import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { appointmentApi, financeApi } from '../../api/staff'
import type { PendingPayment } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState, ErrorNote, Spinner } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { formatPhone, money, whatsappLink } from '../../lib/format'
import { dateOf, dayMonthYear, timeOf } from '../../lib/time'
import { PaymentModal } from './PaymentModal'

const waiting = (days: number) => (days === 0 ? 'desde hoje' : days === 1 ? 'há 1 dia' : `há ${days} dias`)

/** Atendimentos concluídos sem pagamento confirmado, do mais antigo ao mais recente. */
export function PendingPayments({ professionalId }: { professionalId: string }) {
  const { me, tenant } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [paying, setPaying] = useState<PendingPayment | null>(null)
  const [missing, setMissing] = useState<PendingPayment | null>(null)

  // chave sob ['finance', tenant]: o PaymentModal já invalida e a lista, os totais e a aba se atualizam
  const query = useInfiniteQuery({
    queryKey: ['finance', me.tenantId, 'pending', 'list', professionalId],
    queryFn: ({ pageParam }) => financeApi.pendingPayments({ page: pageParam, professionalId: professionalId || undefined }),
    initialPageParam: 0,
    getNextPageParam: (last) => ((last.page + 1) * last.size < last.totalCount ? last.page + 1 : undefined),
  })

  const noShow = useMutation({
    mutationFn: (p: PendingPayment) => appointmentApi.noShow(p.appointmentId),
    onSuccess: () => { toast.success('Falta registrada.'); setMissing(null) },
    onError: (e) => { toast.error(e); setMissing(null) },
    onSettled: () => Promise.all(['agenda', 'finance', 'customer'].map((key) => queryClient.invalidateQueries({ queryKey: [key, me.tenantId] }))),
  })

  if (query.isPending) return <Spinner />
  if (!query.data) return <ErrorNote error={query.error} onRetry={() => query.refetch()} />

  const { totalCount, totalPriceCents } = query.data.pages[0]
  const items = query.data.pages.flatMap((p) => p.items)
  const day = (iso: string) => dayMonthYear(dateOf(iso, tenant.timezone))

  if (totalCount === 0) {
    return <EmptyState title="Nenhum pagamento pendente">Todos os atendimentos concluídos estão com o pagamento resolvido.</EmptyState>
  }

  return (
    <>
      <dl className="grid grid-cols-2 gap-3">
        {[['Atendimentos pendentes', String(totalCount)], ['Soma dos preços', money(totalPriceCents)]].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-dashed border-line bg-surface p-3">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-display text-2xl font-extrabold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mb-4 mt-2 text-sm text-muted">Não é receita: é o preço de tabela do que ainda falta confirmar.</p>

      {query.isError && <ErrorNote error={query.error} onRetry={() => query.refetch()} />}
      <ul className="flex flex-col gap-3">
        {items.map((p) => (
          <li key={p.appointmentId} className="rounded-2xl border border-line bg-surface p-4">
            <div className="flex justify-between gap-3">
              <h2 className="min-w-0 break-words font-bold">{p.customerName}</h2>
              <span className="font-bold">{money(p.priceCents)}</span>
            </div>
            {p.customerPhone && <a href={whatsappLink(p.customerPhone)} target="_blank" rel="noreferrer" className="text-sm font-medium text-tonic underline">{formatPhone(p.customerPhone)}</a>}
            <p className="text-[15px]">{day(p.startAt)} às {timeOf(p.startAt, tenant.timezone)} · {p.serviceName} com {p.professionalName}</p>
            <p className="text-sm text-muted">Aguardando {waiting(p.daysPending)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setPaying(p)}>Confirmar pagamento</Button>
              <Button size="sm" variant="ghost" onClick={() => setMissing(p)}>Marcar falta</Button>
            </div>
          </li>
        ))}
      </ul>
      {query.hasNextPage && (
        <Button variant="secondary" full className="mt-3" loading={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>Carregar mais</Button>
      )}

      {paying && (
        <PaymentModal
          appointment={{ ...paying, id: paying.appointmentId, status: 'COMPLETED', paymentStatus: 'PENDING', paidCents: null, paymentMethod: null }}
          onClose={() => setPaying(null)}
        />
      )}
      <ConfirmDialog
        open={!!missing} title="Registrar falta?" confirmLabel="Registrar falta" danger loading={noShow.isPending}
        onCancel={() => setMissing(null)} onConfirm={() => missing && noShow.mutate(missing)}
      >
        {missing && <p>{missing.customerName}, {missing.serviceName} em {day(missing.startAt)}. A falta entra no histórico do cliente.</p>}
      </ConfirmDialog>
    </>
  )
}
