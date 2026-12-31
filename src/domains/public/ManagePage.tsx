import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { publicApi } from '../../api/public'
import type { PublicAppointment, PickedSlot } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorNote, Skeleton, Spinner } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { maskPhone, money } from '../../lib/format'
import { addDays, todayIn, whenShort, zonedLocalToInstant } from '../../lib/time'
import { AvailabilityCalendar } from './AvailabilityCalendar'
import { usePublic } from './PublicShell'
import { useCustomer } from './useCustomer'

/** Área do cliente: ver, cancelar e remarcar. Para entrar, o cliente confirma o celular com um código. */
export function ManagePage() {
  const { slug, info } = usePublic()
  const toast = useToast()
  const queryClient = useQueryClient()
  const customer = useCustomer(slug)

  /** Sessão acabou (401) ou a pessoa saiu: volta a pedir o celular. */
  function forget() {
    queryClient.setQueryData(['customer-me', slug], null)
    queryClient.removeQueries({ queryKey: ['my-appointments', slug] })
  }

  async function logout() {
    try {
      await publicApi.logout(slug)
      forget()
    } catch (e) {
      toast.error(e)
    }
  }

  async function identified() {
    queryClient.removeQueries({ queryKey: ['my-appointments', slug] })
    await queryClient.invalidateQueries({ queryKey: ['customer-me', slug] })
  }

  return (
    <div className="flex flex-col gap-5">
      <Link to={`/b/${slug}`} className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Voltar para o agendamento
      </Link>
      <h1 className="text-2xl font-extrabold">Meus agendamentos</h1>
      {customer.isPending ? <MyAppointmentsSkeleton />
        : customer.isError ? <ErrorNote error={customer.error} onRetry={() => customer.refetch()} />
        : customer.data ? <List onExpired={forget} onLogout={logout} />
        : info.bookingEnabled ? <Access onIdentified={identified} />
        // travado: a API não envia código novo, então não há formulário a mostrar
        : <p className="rounded-2xl border border-line bg-surface p-4 text-[15px]">O agendamento online ainda não foi liberado, por isso não é possível enviar um código agora.{info.phone ? ` Fale com o estabelecimento: ${info.phone}.` : ''}</p>}
    </div>
  )
}

function Access({ onIdentified }: { onIdentified: () => Promise<void> }) {
  const { slug } = usePublic()
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)

  async function requestCode(e: FormEvent) {
    e.preventDefault()
    if (phone.replace(/\D/g, '').length < 10) return setFailure(new Error('Informe o celular com DDD'))
    setLoading(true); setFailure(null)
    try {
      await publicApi.requestCode(slug, phone)
      setSent(true)
    } catch (error) {
      setFailure(error)
    } finally {
      setLoading(false)
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault()
    setLoading(true); setFailure(null)
    try {
      await publicApi.accessToken(slug, phone, code)
      await onIdentified()
    } catch (error) {
      setFailure(error)
    } finally {
      setLoading(false)
    }
  }

  if (!sent) {
    return (
      <form onSubmit={requestCode} className="flex flex-col gap-4" noValidate>
        <p className="text-[15px] text-muted">Informe o celular que você usou no agendamento. Vamos enviar um código por WhatsApp.</p>
        <TextField label="Celular" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} inputMode="tel" autoComplete="tel" placeholder="(15) 99999-0000" />
        {failure !== null && <ErrorNote error={failure} />}
        <Button type="submit" size="lg" loading={loading}>Enviar código</Button>
      </form>
    )
  }
  return (
    <form onSubmit={verify} className="flex flex-col gap-4">
      <p className="text-[15px] text-muted">Se esse celular tem agendamentos aqui, o código chegou por WhatsApp. Digite os 6 números.</p>
      <TextField
        label="Código de 6 números" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="text-center font-display text-2xl tracking-[0.4em]"
      />
      {failure !== null && <ErrorNote error={failure} />}
      <Button type="submit" size="lg" loading={loading} disabled={code.length !== 6}>Entrar</Button>
      <Button variant="ghost" onClick={() => { setSent(false); setCode(''); setFailure(null) }}>Usar outro celular</Button>
    </form>
  )
}

function List({ onExpired, onLogout }: { onExpired: () => void; onLogout: () => void }) {
  const { slug, info } = usePublic()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [toCancel, setToCancel] = useState<PublicAppointment | null>(null)
  const [toReschedule, setToReschedule] = useState<PublicAppointment | null>(null)
  const [busy, setBusy] = useState(false)

  function fail(e: unknown) {
    if (e instanceof ApiError && e.status === 401) onExpired()
  }

  const key = ['my-appointments', slug]
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      try {
        return await publicApi.myAppointments(slug)
      } catch (e) {
        fail(e)
        throw e
      }
    },
    retry: false,
  })

  async function cancel() {
    if (!toCancel) return
    setBusy(true)
    try {
      const result = await publicApi.cancel(slug, toCancel.id)
      toast.success(result.countedAsAbsence ? 'Cancelado. Como foi fora da antecedência mínima, conta como falta.' : 'Agendamento cancelado.')
      setToCancel(null)
      await queryClient.invalidateQueries({ queryKey: key })
    } catch (e) {
      fail(e)
      toast.error(e)
    } finally {
      setBusy(false)
    }
  }

  async function reschedule(appointment: PublicAppointment, slot: PickedSlot) {
    setBusy(true)
    try {
      await publicApi.reschedule(slug, appointment.id, { at: slot.localStart, professionalId: appointment.professionalId })
      toast.success('Agendamento remarcado.')
      setToReschedule(null)
      await queryClient.invalidateQueries({ queryKey: key })
    } catch (e) {
      fail(e)
      toast.error(e)
      void queryClient.invalidateQueries({ queryKey: ['calendar', slug] })
    } finally {
      setBusy(false)
    }
  }

  if (query.isPending) return <MyAppointmentsSkeleton />
  if (query.isError) return <ErrorNote error={query.error} onRetry={() => query.refetch()} />

  return (
    <>
      {query.data.length === 0 ? (
        <EmptyState title="Você não tem agendamentos" action={info.bookingEnabled ? <Link to={`/b/${slug}`} className="inline-flex h-11 items-center rounded-lg bg-brand px-4 font-semibold text-on-brand">Agendar agora</Link> : undefined}>
          Quando você agendar, ele aparece aqui.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {query.data.map((a) => {
            const deadlineMs = new Date(a.startAt).getTime() - info.minCancelNoticeMin * 60 * 1000
            const pastDeadline = info.minCancelNoticeMin > 0 && Date.now() > deadlineMs
            return (
            <li key={a.id} className="rounded-2xl border border-line bg-surface p-4">
              <p className="font-display text-lg font-extrabold">{a.serviceName}</p>
              <p className="text-[15px]">{whenShort(a.startAt, info.timezone)} com {a.professionalName}</p>
              <p className="text-sm text-muted">{money(a.priceCents)}, pago no local</p>
              {pastDeadline && (
                <p className="mt-2 text-xs text-muted">Cancelamento ou remarcação fora do prazo mínimo ({info.minCancelNoticeMin} min de antecedência).</p>
              )}
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setToReschedule(a)} disabled={pastDeadline}>Remarcar</Button>
                <Button size="sm" variant="ghost" onClick={() => setToCancel(a)} disabled={pastDeadline}>Cancelar</Button>
              </div>
            </li>
            )
          })}
        </ul>
      )}
      <Button variant="ghost" onClick={onLogout}>Sair desta área</Button>

      <ConfirmDialog
        open={!!toCancel} title="Cancelar este agendamento?" confirmLabel="Cancelar agendamento" cancelLabel="Manter" danger loading={busy}
        onCancel={() => setToCancel(null)} onConfirm={cancel}
      >
        {toCancel && <p>{toCancel.serviceName}, {whenShort(toCancel.startAt, info.timezone)}. Cancelamentos fora da antecedência mínima do estabelecimento contam como falta.</p>}
      </ConfirmDialog>

      <Modal open={!!toReschedule} title="Remarcar agendamento" onClose={() => setToReschedule(null)}>
        {toReschedule && (
          <div className="flex flex-col gap-4">
            <p className="text-[15px] text-muted">Agora: {toReschedule.serviceName}, {whenShort(toReschedule.startAt, info.timezone)} com {toReschedule.professionalName}. Escolha o novo horário.</p>
            {info.bookingEnabled
              ? <AvailabilityCalendar itemId={toReschedule.serviceId} professionalId={toReschedule.professionalId} onPick={(s) => reschedule(toReschedule, s)} />
              : <ManualTime busy={busy} onPick={(s) => reschedule(toReschedule, s)} />}
            {busy && <Spinner label="Remarcando" />}
          </div>
        )}
      </Modal>
    </>
  )
}

/** Link travado: o calendário não responde, mas a API ainda aceita remarcar e valida o horário no envio. */
function ManualTime({ busy, onPick }: { busy: boolean; onPick: (slot: PickedSlot) => void }) {
  const { info } = usePublic()
  const today = todayIn(info.timezone)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (date && time) onPick({ startAt: zonedLocalToInstant(date, time, info.timezone), localStart: `${date}T${time}` })
      }}
    >
      <TextField label="Novo dia" type="date" min={today} max={addDays(today, 30)} value={date} onChange={(e) => setDate(e.target.value)} />
      <TextField label="Novo horário" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      <Button type="submit" loading={busy} disabled={!date || !time}>Remarcar para este horário</Button>
    </form>
  )
}

function MyAppointmentsSkeleton() {
  return (
    <ul className="flex flex-col gap-3" aria-busy="true">
      {[0, 1].map((i) => (
        <li key={i} className="rounded-2xl border border-line bg-surface p-4">
          <Skeleton className="mb-2 h-6 w-36" />
          <Skeleton className="mb-1 h-4 w-56" />
          <Skeleton className="h-4 w-20" />
          <div className="mt-3 flex gap-2">
            <Skeleton className="h-8 w-24 rounded-lg" />
            <Skeleton className="h-8 w-20 rounded-lg" />
          </div>
        </li>
      ))}
    </ul>
  )
}
