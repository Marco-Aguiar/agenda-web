import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, Check, ChevronLeft, ChevronRight, MessageCircle, UserX } from 'lucide-react'
import { useState } from 'react'
import { appointmentApi, professionalApi } from '../../api/staff'
import type { Appointment, AppointmentStatus } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { usePermission } from '../../auth/usePermission'
import { Badge } from '../../components/ui/Badge'
import type { Tone } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { SelectField } from '../../components/ui/Field'
import { EmptyState, ErrorNote, PageHeader, Skeleton } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { formatPhone, money, whatsappLink } from '../../lib/format'
import { addDays, dateLong, timeOf, todayIn } from '../../lib/time'

const STATUS: Record<AppointmentStatus, { label: string; tone: Tone }> = {
  HOLD: { label: 'Reservado', tone: 'neutral' },
  CONFIRMED: { label: 'Confirmado', tone: 'info' },
  COMPLETED: { label: 'Concluído', tone: 'good' },
  NO_SHOW: { label: 'Faltou', tone: 'bad' },
  CANCELLED: { label: 'Cancelado', tone: 'neutral' },
  RESCHEDULED: { label: 'Remarcado', tone: 'neutral' },
}

type Action = { kind: 'complete' | 'noShow' | 'cancel'; appointment: Appointment }

export function AgendaPage() {
  const { me, tenant } = useAuth()
  const { can } = usePermission()
  const tenantId = me.tenantId
  const tz = tenant.timezone
  const toast = useToast()
  const queryClient = useQueryClient()
  const today = todayIn(tz)
  const [date, setDate] = useState(today)
  const [professionalId, setProfessionalId] = useState('')
  const [pending, setPending] = useState<Action | null>(null)

  const professionals = useQuery({ queryKey: ['professionals', tenantId], queryFn: professionalApi.list, enabled: can('panel:manage') })
  const agenda = useQuery({
    queryKey: ['agenda', tenantId, date, professionalId],
    queryFn: () => appointmentApi.agenda(date, date, professionalId || undefined),
    refetchInterval: 30_000,
  })

  const run = useMutation({
    mutationFn: ({ kind, appointment }: Action) =>
      kind === 'complete' ? appointmentApi.complete(appointment.id) : kind === 'noShow' ? appointmentApi.noShow(appointment.id) : appointmentApi.cancel(appointment.id),
    onMutate: async ({ kind, appointment }) => {
      await queryClient.cancelQueries({ queryKey: ['agenda', tenantId, date, professionalId] })
      const previous = queryClient.getQueryData<Appointment[]>(['agenda', tenantId, date, professionalId])
      const nextStatus: AppointmentStatus = kind === 'complete' ? 'COMPLETED' : kind === 'noShow' ? 'NO_SHOW' : 'CANCELLED'
      queryClient.setQueryData<Appointment[]>(['agenda', tenantId, date, professionalId], (old) =>
        old?.map((a) => a.id === appointment.id ? { ...a, status: nextStatus } : a),
      )
      setPending(null)
      return { previous }
    },
    onSuccess: (_d, { kind }) => {
      toast.success(kind === 'complete' ? 'Atendimento concluído.' : kind === 'noShow' ? 'Falta registrada.' : 'Agendamento cancelado. O cliente foi avisado.')
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(['agenda', tenantId, date, professionalId], ctx.previous)
      toast.error(e)
      setPending(null)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['agenda', tenantId] }),
  })

  const items = agenda.data ?? []
  const active = items.filter((a) => a.status === 'CONFIRMED' || a.status === 'COMPLETED')
  const revenue = active.reduce((sum, a) => sum + a.priceCents, 0)
  const now = Date.now()

  return (
    <>
      <PageHeader title="Agenda" subtitle={`${dateLong(date)}${date === today ? ' (hoje)' : ''}`} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" aria-label="Dia anterior" onClick={() => setDate(addDays(date, -1))} icon={<ChevronLeft className="size-4" aria-hidden />} />
        <Button variant="secondary" size="sm" onClick={() => setDate(today)} disabled={date === today}>Hoje</Button>
        <Button variant="secondary" size="sm" aria-label="Próximo dia" onClick={() => setDate(addDays(date, 1))} icon={<ChevronRight className="size-4" aria-hidden />} />
        <label className="sr-only" htmlFor="agenda-date">Escolher data</label>
        <input id="agenda-date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-9 rounded-lg border border-line bg-surface px-2 text-sm" />
        {can('panel:manage') && (professionals.data?.length ?? 0) > 1 && (
          <div className="ml-auto min-w-44">
            <SelectField label="Profissional" value={professionalId} onChange={(e) => setProfessionalId(e.target.value)}>
              <option value="">Todos</option>
              {professionals.data!.map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}
            </SelectField>
          </div>
        )}
      </div>

      {agenda.isPending && <AgendaSkeleton />}
      {agenda.isError && <ErrorNote error={agenda.error} onRetry={() => agenda.refetch()} />}
      {agenda.data && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-line bg-surface p-3">
              <p className="text-sm text-muted">Atendimentos</p>
              <p className="font-display text-2xl font-extrabold">{active.length}</p>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3">
              <p className="text-sm text-muted">Valor previsto</p>
              <p className="font-display text-2xl font-extrabold">{money(revenue)}</p>
            </div>
          </div>

          {items.length === 0 ? (
            <EmptyState title="Nenhum agendamento neste dia">Quando os clientes agendarem pelo link ou pelo WhatsApp, eles aparecem aqui.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-3">
              {items.map((a) => {
                const started = new Date(a.startAt).getTime() <= now
                const s = STATUS[a.status]
                return (
                  <li key={a.id} className="flex gap-4 rounded-2xl border border-line bg-surface p-4">
                    <div className="w-14 shrink-0 text-center">
                      <p className="font-display text-xl font-extrabold">{timeOf(a.startAt, tz)}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold">{a.customerName}</p>
                        <Badge tone={s.tone}>{s.label}</Badge>
                        {a.countsAsAbsence && a.status !== 'NO_SHOW' && <Badge tone="warn">Conta como falta</Badge>}
                      </div>
                      <p className="text-[15px]">{a.serviceName}{can('panel:manage') && <span className="text-muted"> com {a.professionalName}</span>}</p>
                      <p className="text-sm text-muted">{money(a.priceCents)}, pago no local</p>
                      <a href={whatsappLink(a.customerPhone)} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-tonic underline">
                        <MessageCircle className="size-4" aria-hidden /> {formatPhone(a.customerPhone)}
                      </a>
                      {a.status === 'CONFIRMED' && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {started && <Button size="sm" icon={<Check className="size-4" aria-hidden />} onClick={() => setPending({ kind: 'complete', appointment: a })}>Concluir</Button>}
                          {started && <Button size="sm" variant="secondary" icon={<UserX className="size-4" aria-hidden />} onClick={() => setPending({ kind: 'noShow', appointment: a })}>Faltou</Button>}
                          <Button size="sm" variant="ghost" icon={<Ban className="size-4" aria-hidden />} onClick={() => setPending({ kind: 'cancel', appointment: a })}>Cancelar</Button>
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      <ConfirmDialog
        open={!!pending}
        title={pending?.kind === 'complete' ? 'Concluir atendimento?' : pending?.kind === 'noShow' ? 'Registrar falta?' : 'Cancelar agendamento?'}
        confirmLabel={pending?.kind === 'complete' ? 'Concluir' : pending?.kind === 'noShow' ? 'Registrar falta' : 'Cancelar agendamento'}
        cancelLabel="Voltar" danger={pending?.kind !== 'complete'} loading={run.isPending}
        onCancel={() => setPending(null)} onConfirm={() => pending && run.mutate(pending)}
      >
        {pending && (
          <p>
            {pending.appointment.customerName}, {pending.appointment.serviceName} às {timeOf(pending.appointment.startAt, tz)}.{' '}
            {pending.kind === 'noShow' && 'A falta entra no histórico do cliente. Você decide depois se quer bloqueá-lo.'}
            {pending.kind === 'cancel' && 'O cliente é avisado por WhatsApp, com sugestões de novos horários.'}
          </p>
        )}
      </ConfirmDialog>
    </>
  )
}

function AgendaSkeleton() {
  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-3">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-xl border border-line bg-surface p-3">
            <Skeleton className="mb-2 h-4 w-24" />
            <Skeleton className="h-8 w-16" />
          </div>
        ))}
      </div>
      <ul className="flex flex-col gap-3" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex gap-4 rounded-2xl border border-line bg-surface p-4">
            <Skeleton className="h-7 w-14 shrink-0" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-20" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
