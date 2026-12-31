import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, CalendarClock, Check, ChevronLeft, ChevronRight, MessageCircle, Plus, UserX } from 'lucide-react'
import { useState } from 'react'
import { appointmentApi, catalogApi, professionalApi } from '../../api/staff'
import type { Appointment, AppointmentStatus } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { usePermission } from '../../auth/usePermission'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { SelectField, TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorNote, PageHeader, Skeleton } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { formatPhone, money, whatsappLink } from '../../lib/format'
import { addDays, dateLong, timeOf, todayIn, zonedLocalToInstant } from '../../lib/time'
import { PAYMENT_METHODS, STATUS } from './labels'
import { PaymentModal } from './PaymentModal'

type Action = { kind: 'noShow' | 'cancel'; appointment: Appointment }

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
  const [creating, setCreating] = useState(false)
  const [rescheduling, setRescheduling] = useState<Appointment | null>(null)
  const [paying, setPaying] = useState<Appointment | null>(null)

  const professionals = useQuery({ queryKey: ['professionals', tenantId], queryFn: professionalApi.list, enabled: can('panel:manage') })
  const agenda = useQuery({
    queryKey: ['agenda', tenantId, date, professionalId],
    queryFn: () => appointmentApi.agenda(date, date, professionalId || undefined),
    refetchInterval: 30_000,
  })

  const run = useMutation({
    mutationFn: ({ kind, appointment }: Action) =>
      kind === 'noShow' ? appointmentApi.noShow(appointment.id) : appointmentApi.cancel(appointment.id),
    onMutate: async ({ kind, appointment }) => {
      await queryClient.cancelQueries({ queryKey: ['agenda', tenantId, date, professionalId] })
      const previous = queryClient.getQueryData<Appointment[]>(['agenda', tenantId, date, professionalId])
      const nextStatus: AppointmentStatus = kind === 'noShow' ? 'NO_SHOW' : 'CANCELLED'
      queryClient.setQueryData<Appointment[]>(['agenda', tenantId, date, professionalId], (old) =>
        old?.map((a) => a.id === appointment.id ? { ...a, status: nextStatus, paymentStatus: null } : a),
      )
      setPending(null)
      return { previous }
    },
    onSuccess: (_d, { kind }) => {
      toast.success(kind === 'noShow' ? 'Falta registrada.' : 'Agendamento cancelado. O cliente foi avisado.')
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(['agenda', tenantId, date, professionalId], ctx.previous)
      toast.error(e)
      setPending(null)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['agenda', tenantId] }),
  })

  const catalog = useQuery({ queryKey: ['catalog', tenantId], queryFn: catalogApi.list, enabled: creating })
  const invalidateAgenda = () => queryClient.invalidateQueries({ queryKey: ['agenda', tenantId] })

  const items = agenda.data ?? []
  const active = items.filter((a) => a.status === 'CONFIRMED' || a.status === 'COMPLETED')
  // Receita realizada é só o que foi confirmado; o resto aparece separado.
  const sum = (list: Appointment[], value: (a: Appointment) => number) => list.reduce((total, a) => total + value(a), 0)
  const received = sum(items.filter((a) => a.paymentStatus === 'PAID'), (a) => a.paidCents ?? 0)
  const unconfirmed = sum(items.filter((a) => a.paymentStatus === 'PENDING'), (a) => a.priceCents)
  const forecast = sum(items.filter((a) => a.status === 'CONFIRMED'), (a) => a.priceCents)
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
        <Button size="sm" icon={<Plus className="size-4" aria-hidden />} onClick={() => setCreating(true)}>Novo agendamento</Button>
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
            {[
              [date === today ? 'Recebido hoje' : 'Recebido no dia', received],
              ['Pendente de confirmação', unconfirmed],
              ['Previsto (confirmados)', forecast],
            ].map(([label, cents]) => (
              <div key={label} className="rounded-xl border border-line bg-surface p-3">
                <p className="text-sm text-muted">{label}</p>
                <p className="font-display text-2xl font-extrabold">{money(Number(cents))}</p>
              </div>
            ))}
          </div>

          {items.length === 0 ? (
            <EmptyState title="Nenhum agendamento neste dia">Quando os clientes agendarem pelo link, pelo WhatsApp ou você criar um agendamento manual, eles aparecem aqui.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-3">
              {items.map((a) => {
                const started = new Date(a.startAt).getTime() <= now
                const s = STATUS[a.status]
                return (
                  <li key={a.id} className={`flex gap-4 rounded-2xl border p-4 ${a.paymentStatus === 'PENDING' ? 'border-[#7a5d12]/50 bg-brass-soft' : 'border-line bg-surface'}`}>
                    <div className="w-14 shrink-0 text-center">
                      <p className="font-display text-xl font-extrabold">{timeOf(a.startAt, tz)}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold">{a.customerName}</p>
                        <Badge tone={s.tone}>{s.label}</Badge>
                        {a.paymentStatus === 'PENDING' && <Badge tone="warn">Pagamento pendente</Badge>}
                        {a.source === 'PANEL' && <Badge tone="neutral">Manual</Badge>}
                        {a.viaRotation && <span className="text-xs text-muted">via rodízio</span>}
                        {a.countsAsAbsence && a.status !== 'NO_SHOW' && <Badge tone="warn">Conta como falta</Badge>}
                      </div>
                      <p className="text-[15px]">{a.serviceName}{can('panel:manage') && <span className="text-muted"> com {a.professionalName}</span>}</p>
                      <p className="text-sm text-muted">
                        {a.paymentStatus === 'PAID' && a.paidCents !== null && a.paymentMethod
                          ? `Pago ${money(a.paidCents)} · ${PAYMENT_METHODS[a.paymentMethod]}`
                          : `${money(a.priceCents)}, pago no local`}
                      </p>
                      {a.customerPhone && (
                        <a href={whatsappLink(a.customerPhone)} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-tonic underline">
                          <MessageCircle className="size-4" aria-hidden /> {formatPhone(a.customerPhone)}
                        </a>
                      )}
                      {a.status === 'CONFIRMED' && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {started && <Button size="sm" icon={<Check className="size-4" aria-hidden />} onClick={() => setPaying(a)}>Concluir</Button>}
                          {started && <Button size="sm" variant="secondary" icon={<UserX className="size-4" aria-hidden />} onClick={() => setPending({ kind: 'noShow', appointment: a })}>Faltou</Button>}
                          <Button size="sm" variant="secondary" icon={<CalendarClock className="size-4" aria-hidden />} onClick={() => setRescheduling(a)}>Remarcar</Button>
                          <Button size="sm" variant="ghost" icon={<Ban className="size-4" aria-hidden />} onClick={() => setPending({ kind: 'cancel', appointment: a })}>Cancelar</Button>
                        </div>
                      )}
                      {a.paymentStatus === 'PENDING' && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button size="sm" icon={<Check className="size-4" aria-hidden />} onClick={() => setPaying(a)}>Confirmar pagamento</Button>
                          <Button size="sm" variant="secondary" icon={<UserX className="size-4" aria-hidden />} onClick={() => setPending({ kind: 'noShow', appointment: a })}>Marcar falta</Button>
                        </div>
                      )}
                      {a.paymentStatus === 'PAID' && can('payment:correct') && (
                        <Button size="sm" variant="ghost" className="mt-2" onClick={() => setPaying(a)}>Corrigir pagamento</Button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      <ManualAppointmentModal key={date}
        open={creating}
        date={date}
        timeZone={tz}
        services={(catalog.data ?? []).filter((item) => item.active)}
        professionals={(professionals.data ?? []).filter((professional) => professional.active)}
        canChooseProfessional={can('panel:manage')}
        ownProfessionalId={me.professionalId}
        onClose={() => setCreating(false)}
        onCreated={() => { setCreating(false); invalidateAgenda() }}
      />

      <RescheduleModal
        appointment={rescheduling}
        timeZone={tz}
        professionals={(professionals.data ?? []).filter((professional) => professional.active)}
        canChooseProfessional={can('panel:manage')}
        onClose={() => setRescheduling(null)}
        onRescheduled={() => { setRescheduling(null); invalidateAgenda() }}
      />

      {paying && <PaymentModal appointment={paying} onClose={() => setPaying(null)} />}

      <ConfirmDialog
        open={!!pending}
        title={pending?.kind === 'noShow' ? 'Registrar falta?' : 'Cancelar agendamento?'}
        confirmLabel={pending?.kind === 'noShow' ? 'Registrar falta' : 'Cancelar agendamento'}
        cancelLabel="Voltar" danger loading={run.isPending}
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
        {[0, 1, 2, 3].map((i) => (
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
/** Máscara de telefone brasileiro: (15) 99999-0000, no máximo 11 dígitos. */
function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 2) return digits ? `(${digits}` : ''
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

/** Profissionais ativos que realizam o serviço escolhido (offer ativa). */
function useProfessionalsForService(professionals: { id: string; displayName: string }[], serviceId: string) {
  const offers = useQueries({
    queries: professionals.map((professional) => ({
      queryKey: ['professional-offers', professional.id],
      queryFn: () => professionalApi.offers(professional.id),
      enabled: !!serviceId,
    })),
  })
  const loading = !!serviceId && offers.some((q) => q.isPending)
  const filtered = !serviceId ? professionals : professionals.filter((_, i) =>
    (offers[i].data ?? []).some((offer) => offer.serviceId === serviceId && offer.active))
  return { filtered, loading }
}

function ManualAppointmentModal({ open, date, timeZone, services, professionals, canChooseProfessional, ownProfessionalId, onClose, onCreated }: {
  open: boolean
  date: string
  timeZone: string
  services: { id: string; name: string }[]
  professionals: { id: string; displayName: string }[]
  canChooseProfessional: boolean
  ownProfessionalId: string | null
  onClose: () => void
  onCreated: () => void
}) {
  const toast = useToast()
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [serviceId, setServiceId] = useState('')
  const [professionalId, setProfessionalId] = useState('')
  const [day, setDay] = useState(date)
  const [clock, setClock] = useState('10:00')
  const [notifyCustomer, setNotifyCustomer] = useState(true)
  const { filtered: serviceProfessionals, loading: loadingProfessionals } =
    useProfessionalsForService(professionals, serviceId)
  const noProfessionalForService = !!serviceId && professionals.length > 0 && !loadingProfessionals && serviceProfessionals.length === 0

  const create = useMutation({
    mutationFn: () => appointmentApi.createManual({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      serviceId,
      professionalId: canChooseProfessional ? (professionalId || null) : ownProfessionalId,
      startAt: zonedLocalToInstant(day, clock, timeZone),
      notifyCustomer,
    }),
    onSuccess: () => { toast.success('Agendamento manual criado.'); onCreated() },
    onError: (e) => toast.error(e),
  })

  const valid = customerName.trim().length >= 2 && customerPhone.replace(/\D/g, '').length >= 10 && !!serviceId && !!day && !!clock && !noProfessionalForService

  return (
    <Modal
      open={open}
      title="Novo agendamento manual"
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Voltar</Button>
          <Button loading={create.isPending} disabled={!valid} onClick={() => create.mutate()}>Criar agendamento</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">Para cliente de telefone ou balcão. Ele entra confirmado, sem código de verificação, e o horário sai da venda online.</p>
        <TextField label="Nome do cliente" value={customerName} onChange={(e) => setCustomerName(e.target.value)} autoComplete="name" />
        <TextField label="WhatsApp do cliente" value={customerPhone} onChange={(e) => setCustomerPhone(maskPhone(e.target.value))} inputMode="tel" autoComplete="tel" placeholder="(15) 99999-0000" maxLength={15} />
        <SelectField label="Serviço" value={serviceId} onChange={(e) => { setServiceId(e.target.value); setProfessionalId('') }}>
          <option value="">Escolha o serviço</option>
          {services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
        </SelectField>
        {canChooseProfessional && (
          noProfessionalForService ? (
            <p className="rounded-xl border border-line bg-surface p-3 text-sm text-muted">
              No momento não há profissionais registrados para esse serviço.
            </p>
          ) : (
            <SelectField label="Profissional" value={professionalId} onChange={(e) => setProfessionalId(e.target.value)}>
              <option value="">Qualquer profissional disponível</option>
              {serviceProfessionals.map((professional) => <option key={professional.id} value={professional.id}>{professional.displayName}</option>)}
            </SelectField>
          )
        )}
        {!canChooseProfessional && noProfessionalForService && (
          <p className="rounded-xl border border-line bg-surface p-3 text-sm text-muted">
            No momento não há profissionais registrados para esse serviço.
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Data" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          <TextField label="Hora" type="time" value={clock} onChange={(e) => setClock(e.target.value)} />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={notifyCustomer} onChange={(e) => setNotifyCustomer(e.target.checked)} className="mt-1" />
          <span>Avisar o cliente por WhatsApp</span>
        </label>
      </div>
    </Modal>
  )
}

function RescheduleModal({ appointment, timeZone, professionals, canChooseProfessional, onClose, onRescheduled }: {
  appointment: Appointment | null
  timeZone: string
  professionals: { id: string; displayName: string }[]
  canChooseProfessional: boolean
  onClose: () => void
  onRescheduled: () => void
}) {
  const toast = useToast()
  const [day, setDay] = useState('')
  const [clock, setClock] = useState('10:00')
  const [professionalId, setProfessionalId] = useState('')
  const [notifyCustomer, setNotifyCustomer] = useState(true)
  const { filtered: serviceProfessionals } =
    useProfessionalsForService(professionals, appointment?.serviceId ?? '')

  const reschedule = useMutation({
    mutationFn: () => appointmentApi.rescheduleManual(appointment!.id, {
      startAt: zonedLocalToInstant(day, clock, timeZone),
      professionalId: canChooseProfessional ? (professionalId || appointment!.professionalId) : appointment!.professionalId,
      notifyCustomer,
    }),
    onSuccess: () => { toast.success('Agendamento remarcado.'); onRescheduled() },
    onError: (e) => toast.error(e),
  })

  return (
    <Modal
      open={!!appointment}
      title="Remarcar agendamento"
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Voltar</Button>
          <Button loading={reschedule.isPending} disabled={!day || !clock} onClick={() => reschedule.mutate()}>Confirmar remarcação</Button>
        </>
      )}
    >
      {appointment && (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted">
            {appointment.customerName}, {appointment.serviceName} com {appointment.professionalName}. Remarcação pela equipe não conta como falta.
          </p>
          {canChooseProfessional && (
            <SelectField label="Profissional" value={professionalId} onChange={(e) => setProfessionalId(e.target.value)}>
              <option value="">Manter {appointment.professionalName}</option>
              {serviceProfessionals.map((professional) => <option key={professional.id} value={professional.id}>{professional.displayName}</option>)}
            </SelectField>
          )}
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Nova data" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
            <TextField label="Nova hora" type="time" value={clock} onChange={(e) => setClock(e.target.value)} />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={notifyCustomer} onChange={(e) => setNotifyCustomer(e.target.checked)} className="mt-1" />
            <span>Avisar o cliente por WhatsApp</span>
          </label>
        </div>
      )}
    </Modal>
  )
}