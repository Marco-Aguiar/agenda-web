import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { customerApi } from '../../api/staff'
import { useAuth } from '../../auth/AuthProvider'
import { usePermission } from '../../auth/usePermission'
import { Button } from '../../components/ui/Button'
import { ErrorNote, Spinner } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { dateOf, dayMonthYear } from '../../lib/time'

export function ReactivationSection({ customerId }: { customerId: string }) {
  const { me, tenant } = useAuth()
  const { can } = usePermission()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const query = useQuery({ queryKey: ['customer', me.tenantId, customerId, 'reactivation'], queryFn: () => customerApi.reactivation(customerId) })
  const change = useMutation({
    mutationFn: (optOut: boolean) => customerApi.setOptOut(customerId, optOut),
    onSuccess: (_data, optOut) => { toast.success(optOut ? 'Pronto. Este cliente não será mais chamado.' : 'Pedido removido. O cliente só volta a ser chamado depois de autorizar o contato de novo.'); setConfirming(false) },
    onError: toast.error,
    onSettled: () => Promise.all(['inactive', 'customer'].map((key) => queryClient.invalidateQueries({ queryKey: [key, me.tenantId] }))),
  })
  const day = (iso: string) => dayMonthYear(dateOf(iso, tenant.timezone))
  const data = query.data

  return (
    <>
      <h3 className="mb-1 mt-4 font-bold">Reativação</h3>
      {query.isPending && <Spinner />}
      {query.isError && <ErrorNote error={query.error} onRetry={() => query.refetch()} />}
      {data && (
        <>
          {data.optOut && (
            <div className="rounded-xl bg-brass-soft p-3 text-sm">
              <p>
                Pediu para não ser chamado
                {data.optOutAt && ` (em ${day(data.optOutAt)}${data.optOutByName ? `, por ${data.optOutByName}` : ''})`}.
              </p>
              {can('panel:manage') && (
                <Button size="sm" variant="secondary" className="mt-2" loading={change.isPending}
                  onClick={() => (confirming ? change.mutate(false) : setConfirming(true))}>
                  {confirming ? 'Confirmar liberação' : 'Liberar contato'}
                </Button>
              )}
            </div>
          )}
          {!data.optOut && (
            <div className="mb-2 text-sm">
              {confirming && !can('panel:manage') && <p className="mb-1 text-muted">Só o dono ou o gerente pode desfazer.</p>}
              <Button size="sm" variant="secondary" loading={change.isPending}
                onClick={() => (confirming ? change.mutate(true) : setConfirming(true))}>
                {confirming ? 'Confirmar: não chamar mais' : 'Não chamar mais'}
              </Button>
            </div>
          )}
          {data.lastContactAt && <p className="mt-1 text-sm">Último contato em {day(data.lastContactAt)}</p>}
          {data.contacts.length === 0 ? (
            <p className="text-sm text-muted">Nenhum contato registrado.</p>
          ) : (
            <ul className="mt-1 text-sm">
              {data.contacts.slice(0, 5).map((c) => (
                <li key={c.id} className="py-1">
                  Chamado em {day(c.contactedAt)} por {c.contactedByName}
                  {c.note && <span className="block text-muted">{c.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  )
}
