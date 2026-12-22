import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { customerApi } from '../../api/staff'
import type { AbsenceLevel, Customer } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { Badge } from '../../components/ui/Badge'
import type { Tone } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { TextField } from '../../components/ui/Field'
import { EmptyState, ErrorNote, PageHeader, Spinner } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { formatPhone, whatsappLink } from '../../lib/format'
import { useDebounced } from '../../lib/useDebounced'

export const LEVELS: Record<AbsenceLevel, { label: string; tone: Tone }> = {
  NOVO_CLIENTE: { label: 'Novo cliente', tone: 'info' },
  NUNCA_FALTA: { label: 'Nunca faltou', tone: 'good' },
  FALTA_RARAMENTE: { label: 'Falta raramente', tone: 'neutral' },
  FALTA_AS_VEZES: { label: 'Falta às vezes', tone: 'warn' },
  FALTA_COM_FREQUENCIA: { label: 'Falta com frequência', tone: 'bad' },
}

export function CustomersPage() {
  const { isOwner } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const term = useDebounced(search.trim())
  const [target, setTarget] = useState<{ customer: Customer; block: boolean } | null>(null)

  const query = useQuery({ queryKey: ['customers', term], queryFn: () => customerApi.list(term) })
  const change = useMutation({
    mutationFn: ({ customer, block }: { customer: Customer; block: boolean }) => (block ? customerApi.block(customer.id) : customerApi.unblock(customer.id)),
    onSuccess: (_d, { block }) => {
      toast.success(block ? 'Cliente bloqueado. Ele foi avisado por WhatsApp.' : 'Cliente desbloqueado.')
      setTarget(null)
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: (e) => { toast.error(e); setTarget(null) },
  })

  return (
    <>
      <PageHeader title="Clientes" subtitle={isOwner ? 'Todos os clientes do estabelecimento.' : 'Clientes que já foram atendidos por você.'} />
      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-[2.35rem] size-4 text-muted" aria-hidden />
        <TextField label="Buscar por nome ou celular" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" type="search" />
      </div>

      {query.isPending && <Spinner />}
      {query.isError && <ErrorNote error={query.error} onRetry={() => query.refetch()} />}
      {query.data && (query.data.length === 0 ? (
        <EmptyState title={term ? 'Nenhum cliente encontrado' : 'Ainda não há clientes'}>
          {term ? 'Confira o nome ou o número digitado.' : 'Os clientes aparecem aqui depois do primeiro agendamento.'}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {query.data.map((c) => {
            const level = LEVELS[c.absenceLevel]
            return (
              <li key={c.id} className="rounded-2xl border border-line bg-white p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold">{c.name}</p>
                  <Badge tone={level.tone}>{level.label}</Badge>
                  {c.blocked && <Badge tone="bad">Bloqueado</Badge>}
                </div>
                <a href={whatsappLink(c.phone)} target="_blank" rel="noreferrer" className="text-sm font-medium text-tonic underline">{formatPhone(c.phone)}</a>
                <p className="text-sm text-muted">{c.absenceCount === 0 ? 'Nenhuma falta' : c.absenceCount === 1 ? '1 falta' : `${c.absenceCount} faltas`}</p>
                <div className="mt-3">
                  {c.blocked
                    ? <Button size="sm" variant="secondary" onClick={() => setTarget({ customer: c, block: false })}>Desbloquear</Button>
                    : <Button size="sm" variant="ghost" onClick={() => setTarget({ customer: c, block: true })}>Bloquear</Button>}
                </div>
              </li>
            )
          })}
        </ul>
      ))}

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
