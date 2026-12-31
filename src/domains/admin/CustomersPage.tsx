import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import type { InfiniteData } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { customerApi } from '../../api/staff'
import type { AbsenceLevel, Customer } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { usePermission } from '../../auth/usePermission'
import { Badge } from '../../components/ui/Badge'
import type { Tone } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { TextField } from '../../components/ui/Field'
import { Tabs } from '../../components/ui/Tabs'
import { EmptyState, ErrorNote, PageHeader, Skeleton } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { formatPhone, whatsappLink } from '../../lib/format'
import { useDebounced } from '../../lib/useDebounced'
import { CustomerRecord } from './CustomerRecord'
import { InactiveCustomers } from './InactiveCustomers'

export const LEVELS: Record<AbsenceLevel, { label: string; tone: Tone }> = {
  NOVO_CLIENTE: { label: 'Novo cliente', tone: 'info' },
  NUNCA_FALTA: { label: 'Nunca faltou', tone: 'good' },
  FALTA_RARAMENTE: { label: 'Falta raramente', tone: 'neutral' },
  FALTA_AS_VEZES: { label: 'Falta às vezes', tone: 'warn' },
  FALTA_COM_FREQUENCIA: { label: 'Falta com frequência', tone: 'bad' },
}

export function CustomersPage() {
  const { me } = useAuth()
  const { can } = usePermission()
  const tenantId = me.tenantId
  const toast = useToast()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const term = useDebounced(search.trim())
  const [target, setTarget] = useState<{ customer: Customer; block: boolean } | null>(null)

  const [opened, setOpened] = useState<Customer | null>(null)
  const [tab, setTab] = useState<'all' | 'inactive'>('all')

  const query = useInfiniteQuery({
    queryKey: ['customers', tenantId, term],
    queryFn: ({ pageParam }) => customerApi.list(term, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, _pages, lastPageParam) =>
      lastPage.length === 30 ? lastPageParam + 1 : undefined,
  })
  const customers = query.data?.pages.flat() ?? []

  const change = useMutation({
    mutationFn: ({ customer, block }: { customer: Customer; block: boolean }) => (block ? customerApi.block(customer.id) : customerApi.unblock(customer.id)),
    onMutate: async ({ customer, block }) => {
      await queryClient.cancelQueries({ queryKey: ['customers', tenantId, term] })
      const previous = queryClient.getQueryData<InfiniteData<Customer[]>>(['customers', tenantId, term])
      queryClient.setQueryData<InfiniteData<Customer[]>>(['customers', tenantId, term], (old) =>
        old ? { ...old, pages: old.pages.map((page) => page.map((c) => c.id === customer.id ? { ...c, blocked: block } : c)) } : old,
      )
      setTarget(null)
      return { previous }
    },
    onSuccess: (_d, { block }) => {
      toast.success(block ? 'Cliente bloqueado. Ele foi avisado por WhatsApp.' : 'Cliente desbloqueado.')
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(['customers', tenantId, term], ctx.previous)
      toast.error(e)
      setTarget(null)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['customers', tenantId] }),
  })

  return (
    <>
      <PageHeader title="Clientes" subtitle={can('panel:manage') ? 'Todos os clientes do estabelecimento.' : 'Clientes que já foram atendidos por você.'} />
      <Tabs<'all' | 'inactive'> active={tab} onChange={setTab} tabs={[{ id: 'all', label: 'Todos' }, { id: 'inactive', label: 'Sumidos' }]} />
      {tab === 'inactive' ? <InactiveCustomers /> : (
        <>
        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-3 top-[2.35rem] size-4 text-muted" aria-hidden />
          <TextField label="Buscar por nome ou celular" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" type="search" />
        </div>

        {query.isPending && <CustomersSkeleton />}
        {query.isError && <ErrorNote error={query.error} onRetry={() => query.refetch()} />}
        {query.data && (customers.length === 0 ? (
          <EmptyState title={term ? 'Nenhum cliente encontrado' : 'Ainda não há clientes'}>
            {term ? 'Confira o nome ou o número digitado.' : 'Os clientes aparecem aqui depois do primeiro agendamento.'}
          </EmptyState>
        ) : (
          <>
            <ul className="flex flex-col gap-3">
              {customers.map((c) => {
                const level = LEVELS[c.absenceLevel]
                return (
                  <li key={c.id} className="rounded-2xl border border-line bg-surface p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold">{c.name}</p>
                      <Badge tone={level.tone}>{level.label}</Badge>
                      {c.blocked && <Badge tone="bad">Bloqueado</Badge>}
                    </div>
                    <a href={whatsappLink(c.phone)} target="_blank" rel="noreferrer" className="text-sm font-medium text-tonic underline">{formatPhone(c.phone)}</a>
                    <p className="text-sm text-muted">{c.absenceCount === 0 ? 'Nenhuma falta' : c.absenceCount === 1 ? '1 falta' : `${c.absenceCount} faltas`}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" onClick={() => setOpened(c)}>Ver ficha</Button>
                      {c.blocked
                        ? <Button size="sm" variant="secondary" onClick={() => setTarget({ customer: c, block: false })}>Desbloquear</Button>
                        : <Button size="sm" variant="ghost" onClick={() => setTarget({ customer: c, block: true })}>Bloquear</Button>}
                    </div>
                  </li>
                )
              })}
            </ul>
            {query.hasNextPage && (
              <Button variant="secondary" full onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage} className="mt-2">
                Carregar mais
              </Button>
            )}
          </>
        ))}
        </>
      )}

      {opened && <CustomerRecord customer={opened} onClose={() => setOpened(null)} />}

      <ConfirmDialog
        open={!!target} title={target?.block ? 'Bloquear este cliente?' : 'Desbloquear este cliente?'}
        confirmLabel={target?.block ? 'Bloquear' : 'Desbloquear'} danger={target?.block} loading={change.isPending}
        onCancel={() => setTarget(null)} onConfirm={() => target && change.mutate(target)}
      >
        {target?.block
          ? <p>{target.customer.name} não conseguirá agendar nem pelo link nem pelo WhatsApp, em nenhum profissional. Ele recebe uma mensagem explicando que precisa ir presencialmente. Você pode desbloquear quando ele aparecer.</p>
          : <p>{target?.customer.name} volta a poder agendar normalmente.</p>}
      </ConfirmDialog>
    </>
  )
}

function CustomersSkeleton() {
  return (
    <ul className="flex flex-col gap-3" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <li key={i} className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex gap-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-5 w-20" />
          </div>
          <Skeleton className="mt-2 h-4 w-28" />
          <Skeleton className="mt-1 h-4 w-20" />
          <Skeleton className="mt-3 h-8 w-24 rounded-lg" />
        </li>
      ))}
    </ul>
  )
}
