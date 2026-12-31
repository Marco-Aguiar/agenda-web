import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { customerApi, INACTIVE_PAGE_SIZE } from '../../api/staff'
import type { InactiveCustomer, InactiveSort } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { usePermission } from '../../auth/usePermission'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { SelectField, TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorNote, Spinner } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { formatPhone, money, whatsappLink } from '../../lib/format'
import { dateOf, dayMonthYear } from '../../lib/time'
import { useDebounced } from '../../lib/useDebounced'

export function InactiveCustomers() {
  const { me, tenant } = useAuth()
  const { can } = usePermission()
  const tenantId = me.tenantId
  const toast = useToast()
  const queryClient = useQueryClient()
  const [preset, setPreset] = useState('45')
  const [custom, setCustom] = useState('120')
  const [sort, setSort] = useState<InactiveSort>('days')
  const [includeNeverVisited, setIncludeNeverVisited] = useState(false)
  const [showContacted, setShowContacted] = useState(false)
  const [contacting, setContacting] = useState<InactiveCustomer | null>(null)
  const [note, setNote] = useState('')
  const [optingOut, setOptingOut] = useState<InactiveCustomer | null>(null)

  const days = Number(useDebounced(preset === 'custom' ? custom : preset))
  const validDays = Number.isInteger(days) && days >= 1 && days <= 3650

  const query = useInfiniteQuery({
    queryKey: ['inactive', tenantId, days, sort, includeNeverVisited, showContacted],
    // recontactDays 0 mostra também quem foi contatado há pouco; sem ele vale o padrão do backend.
    queryFn: ({ pageParam }) => customerApi.inactive({ days, sort, includeNeverVisited, recontactDays: showContacted ? 0 : undefined, page: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, _pages, lastPageParam) => (lastPage.length === INACTIVE_PAGE_SIZE ? lastPageParam + 1 : undefined),
    enabled: validDays,
  })
  const list = query.data?.pages.flat() ?? []
  const refresh = () => Promise.all(['inactive', 'customer'].map((key) => queryClient.invalidateQueries({ queryKey: [key, tenantId] })))

  const contact = useMutation({
    mutationFn: (c: InactiveCustomer) => customerApi.markContacted(c.customerId, note.trim() || undefined),
    onSuccess: () => { toast.success('Contato registrado.'); setContacting(null) },
    onError: toast.error,
    onSettled: refresh,
  })
  const optOut = useMutation({
    mutationFn: (c: InactiveCustomer) => customerApi.setOptOut(c.customerId, true),
    onSuccess: () => { toast.success('Pronto. Este cliente não aparece mais para ser chamado.'); setOptingOut(null) },
    onError: toast.error,
    onSettled: refresh,
  })

  const day = (iso: string) => dayMonthYear(dateOf(iso, tenant.timezone))

  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <SelectField label="Sem vir há mais de" value={preset} onChange={(e) => setPreset(e.target.value)}>
          {['30', '45', '60', '90'].map((d) => <option key={d} value={d}>{d} dias</option>)}
          <option value="custom">Personalizado</option>
        </SelectField>
        {preset === 'custom' && (
          <TextField label="Quantos dias" type="number" min={1} max={3650} inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value)}
            error={validDays ? undefined : 'Informe de 1 a 3650 dias'} />
        )}
        <SelectField label="Ordenar por" value={sort} onChange={(e) => setSort(e.target.value as InactiveSort)}>
          <option value="days">Mais tempo sem vir</option>
          <option value="spent">Maior gasto</option>
        </SelectField>
        <label className="flex items-center gap-3 text-[15px]">
          <input type="checkbox" className="size-5" checked={includeNeverVisited} onChange={(e) => setIncludeNeverVisited(e.target.checked)} />
          Incluir quem nunca veio
        </label>
        <label className="flex items-center gap-3 text-[15px]">
          <input type="checkbox" className="size-5" checked={showContacted} onChange={(e) => setShowContacted(e.target.checked)} />
          Mostrar contatados há pouco
        </label>
      </div>
      <p className="mb-3 text-sm text-muted">
        Nada é enviado automaticamente. Quem tem horário marcado, está bloqueado ou pediu para não ser chamado não aparece.
        {!can('panel:manage') && ' Visitas, gasto e serviço contam só os seus atendimentos.'}
      </p>

      {query.isLoading && <Spinner />}
      {query.isError && <ErrorNote error={query.error} onRetry={() => query.refetch()} />}
      {query.data && (list.length === 0 ? (
        <EmptyState title="Ninguém sumido por aqui">Nenhum cliente se encaixa nesse filtro.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.map((c) => (
            <li key={c.customerId} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold">{c.name}</p>
                {c.neverVisited && <Badge tone="info">Nunca veio</Badge>}
                {c.lastContactedAt && <Badge tone="warn">Contatado em {day(c.lastContactedAt)}</Badge>}
                {c.eligible === false && <Badge tone="neutral">Sem autorização de contato</Badge>}
              </div>
              {c.eligible === false
                ? <p className="text-sm text-muted">{formatPhone(c.phone)}</p>
                : <a href={whatsappLink(c.phone)} target="_blank" rel="noreferrer" className="text-sm font-medium text-tonic underline">{formatPhone(c.phone)}</a>}
              {c.lastVisitAt
                ? <p className="text-[15px]">Última visita {day(c.lastVisitAt)}, há {c.daysSinceLastVisit} dias</p>
                : <p className="text-[15px]">Cadastrado em {day(c.customerSince)}</p>}
              {!c.neverVisited && (
                <p className="text-sm text-muted">
                  {c.completedVisits === 1 ? '1 visita' : `${c.completedVisits} visitas`} · {money(c.totalSpentCents)} gastos
                  {c.topService && ` · Mais feito: ${c.topService.serviceName}`}
                </p>
              )}
              {c.lastContactedByName && <p className="text-sm text-muted">Último contato por {c.lastContactedByName}</p>}
              {c.eligible === false && (
                <p className="mt-2 text-sm text-muted">Este cliente ainda não autorizou contato de reativação, então não pode ser chamado. Ele pode autorizar ao agendar pelo link.</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {c.eligible !== false && <Button size="sm" variant="secondary" onClick={() => { setNote(''); setContacting(c) }}>Marcar contatado</Button>}
                <Button size="sm" variant="ghost" onClick={() => setOptingOut(c)}>Não chamar mais</Button>
              </div>
            </li>
          ))}
        </ul>
      ))}
      {query.hasNextPage && (
        <Button variant="secondary" full className="mt-2" loading={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>Carregar mais</Button>
      )}

      {contacting && (
        <Modal open title={`Contato com ${contacting.name}`} onClose={() => setContacting(null)}
          footer={<><Button variant="secondary" onClick={() => setContacting(null)}>Voltar</Button><Button type="submit" form="contact" loading={contact.isPending}>Registrar contato</Button></>}>
          <form id="contact" onSubmit={(e) => { e.preventDefault(); contact.mutate(contacting) }}>
            <TextField label="Observação (opcional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </form>
        </Modal>
      )}

      <ConfirmDialog open={!!optingOut} title="Não chamar mais este cliente?" confirmLabel="Não chamar mais" danger loading={optOut.isPending}
        onCancel={() => setOptingOut(null)} onConfirm={() => optingOut && optOut.mutate(optingOut)}>
        <p>{optingOut?.name} sai da lista de sumidos.{can('panel:manage') ? ' Dá para liberar de novo na ficha do cliente.' : ' Só o dono ou o gerente pode desfazer.'}</p>
      </ConfirmDialog>
    </>
  )
}
