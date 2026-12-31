import clsx from 'clsx'
import { ArrowLeft, CalendarOff, CheckCircle2, ChevronRight, Timer } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { publicApi } from '../../api/public'
import type { ConsentChoice, HoldResponse, PublicAppointment, PublicItem, PublicProfessional, PickedSlot } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { CheckField, TextField } from '../../components/ui/Field'
import { ErrorNote, Spinner } from '../../components/ui/feedback'
import { useLegal } from '../legal/LegalDocs'
import { isEmail, maskPhone, money } from '../../lib/format'
import { countdown, secondsUntil, whenShort } from '../../lib/time'
import { AvailabilityCalendar } from './AvailabilityCalendar'
import { usePublic } from './PublicShell'
import { useCustomer } from './useCustomer'

type Step = 'service' | 'professional' | 'time' | 'details' | 'code' | 'done'
const ANY = 'any' as const

export function BookingPage() {
  const { slug, info } = usePublic()
  const queryClient = useQueryClient()
  const customer = useCustomer(slug)
  const [step, setStep] = useState<Step>('service')
  const [item, setItem] = useState<PublicItem | null>(null)
  const [professional, setProfessional] = useState<PublicProfessional | typeof ANY | null>(null)
  const [slot, setSlot] = useState<PickedSlot | null>(null)
  const [hold, setHold] = useState<HoldResponse | null>(null)
  /** O que o cliente marcou no formulário: vai de novo na confirmação, que é quando o consentimento é gravado. */
  const [consents, setConsents] = useState<ConsentChoice | null>(null)
  const [confirmed, setConfirmed] = useState<PublicAppointment | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [autoHolding, setAutoHolding] = useState(false)

  function reset() {
    setStep('service'); setItem(null); setProfessional(null); setSlot(null); setHold(null); setConfirmed(null); setNotice(null); setAutoHolding(false)
  }

  /** A identificação mudou no servidor (cookie novo ou vencido): pergunta de novo. */
  function refreshCustomer() {
    queryClient.removeQueries({ queryKey: ['my-appointments', slug] })
    void queryClient.invalidateQueries({ queryKey: ['customer-me', slug] })
  }

  /** 409 também é a resposta do link travado: pergunta de novo se ele segue liberado. */
  function recheckPublication() {
    void queryClient.invalidateQueries({ queryKey: ['public', slug] })
  }

  /** Cliente já identificado: a API devolve a reserva confirmada, sem código. */
  function finishConfirmed(h: HoldResponse) {
    if (!item) return
    const prof = info.professionals.find((p) => p.id === h.professionalId)
    const offer = prof?.offers.find((o) => o.itemId === item.id)
    setConfirmed({
      id: h.appointmentId, status: 'CONFIRMED', startAt: h.startAt, endAt: h.startAt,
      professionalId: h.professionalId, professionalName: prof?.displayName ?? '',
      serviceId: item.id, serviceName: item.name, priceCents: offer?.priceCents ?? item.minPriceCents,
    })
    refreshCustomer()
    setStep('done')
  }

  async function handleSlotPick(s: PickedSlot) {
    setSlot(s)
    setNotice(null)
    if (customer.data && item) {
      setAutoHolding(true)
      setStep('details')
      try {
        const h = await publicApi.hold(slug, { itemId: item.id, professionalId, at: s.localStart })
        if (h.confirmed) finishConfirmed(h)
        else refreshCustomer()
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          recheckPublication()
          setNotice('Horário não está mais disponível. Escolha outro.')
          setStep('time')
        } else {
          // 400: cliente identificado ainda sem o aceite das mensagens do agendamento; o formulário pede
          if (error instanceof ApiError && error.status === 400) setNotice(error.message)
          refreshCustomer()
          setStep('details')
        }
      } finally {
        setAutoHolding(false)
      }
      return
    }
    setStep('details')
  }

  const professionalId = professional && professional !== ANY ? professional.id : null
  const back: Partial<Record<Step, Step>> = { professional: 'service', time: 'professional', details: 'time' }

  if (!info.bookingEnabled && step !== 'done') {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-surface p-6 text-center">
        <CalendarOff className="mx-auto mb-3 size-10 text-muted" aria-hidden />
        <h1 className="text-2xl font-extrabold">Agendamento online ainda não liberado</h1>
        <p className="mt-2 text-muted">{info.name} está terminando de configurar a agenda.{info.phone ? ` Para marcar um horário, ligue para ${info.phone}.` : ''}</p>
        {customer.data && <p className="mt-4"><Link to={`/b/${slug}/meus-agendamentos`} className="font-semibold underline">Ver meus agendamentos</Link></p>}
        <p className="mt-4 text-sm text-muted"><a href={`/b/${slug}/termos`} target="_blank" rel="noreferrer" className="underline">Termos de uso e privacidade</a></p>
      </div>
    )
  }

  if (info.items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-surface p-6 text-center">
        <h2 className="text-lg font-bold">Agenda ainda não disponível</h2>
        <p className="mt-1 text-muted">Este estabelecimento ainda não cadastrou serviços para agendamento online.{info.phone ? ` Ligue para ${info.phone}.` : ''}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {step !== 'done' && step !== 'code' && (
        <nav aria-label="Seu agendamento" className="flex flex-wrap items-center gap-2 text-sm">
          {back[step] && (
            <Button size="sm" variant="ghost" icon={<ArrowLeft className="size-4" aria-hidden />} onClick={() => setStep(back[step]!)}>Voltar</Button>
          )}
          {item && step !== 'service' && <Chip label={item.name} onClick={() => setStep('service')} />}
          {professional && step !== 'service' && step !== 'professional' && (
            <Chip label={professional === ANY ? 'Qualquer profissional' : professional.displayName} onClick={() => setStep('professional')} />
          )}
          {slot && step === 'details' && <Chip label={whenShort(slot.startAt, info.timezone)} onClick={() => setStep('time')} />}
        </nav>
      )}

      {notice && <p role="alert" className="rounded-xl bg-brass-soft p-3 text-sm text-[#7a5d12]">{notice}</p>}

      {step === 'service' && (
        <section>
          <h1 className="mb-3 text-2xl font-extrabold">O que você quer fazer?</h1>
          <ul className="flex flex-col gap-2">
            {info.items.map((it) => (
              <li key={it.id}>
                <button
                  type="button"
                  onClick={() => { setItem(it); setProfessional(null); setSlot(null); setNotice(null); setStep('professional') }}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 text-left transition-all duration-150 hover:border-brand hover:shadow-sm active:scale-[0.99]"
                >
                  <span>
                    <span className="block font-bold">{it.name}</span>
                    {it.kind === 'COMBO' && it.parts.length > 0 && <span className="block text-sm text-muted">{it.parts.join(' + ')}</span>}
                  </span>
                  <span className="flex items-center gap-1 text-sm text-muted">a partir de {money(it.minPriceCents)}<ChevronRight className="size-4" aria-hidden /></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {step === 'professional' && item && (
        <section>
          <h1 className="mb-3 text-2xl font-extrabold">Com quem?</h1>
          <ul className="flex flex-col gap-2">
            <li>
              <ChoiceCard title="Qualquer profissional" detail="Definimos quem atende na hora de reservar" onClick={() => { setProfessional(ANY); setSlot(null); setStep('time') }} />
            </li>
            {info.professionals.filter((p) => p.offers.some((o) => o.itemId === item.id)).map((p) => {
              const offer = p.offers.find((o) => o.itemId === item.id)!
              return (
                <li key={p.id}>
                  <ChoiceCard title={p.displayName} detail={`${money(offer.priceCents)}, ${offer.durationMin} min`} onClick={() => { setProfessional(p); setSlot(null); setStep('time') }} />
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {step === 'time' && item && (
        <section>
          <h1 className="mb-3 text-2xl font-extrabold">Quando?</h1>
          <AvailabilityCalendar itemId={item.id} professionalId={professionalId} onPick={handleSlotPick} />
        </section>
      )}

      {step === 'details' && item && slot && (
        autoHolding
          ? <p className="py-12 text-center text-muted">Confirmando agendamento…</p>
          : <DetailsStep
              item={item}
              slot={slot}
              professionalId={professionalId}
              professionalName={professional && professional !== ANY ? professional.displayName : ''}
              onHeld={(h, chosen) => {
            setNotice(null)
            // com o cookie do cliente, até a reserva pelo formulário já volta confirmada
            if (h.confirmed) return finishConfirmed(h)
            setConsents(chosen)
            setHold(h)
            setStep('code')
          }}
              onSlotTaken={(message) => { recheckPublication(); setSlot(null); setNotice(message); setStep('time') }}
            />
      )}

      {step === 'code' && hold && slot && consents && (
        <CodeStep
          hold={hold}
          consents={consents}
          onBlocked={recheckPublication}
          onConfirmed={(appointment) => { refreshCustomer(); setConfirmed(appointment); setStep('done') }}
          onExpired={() => { setHold(null); setSlot(null); setNotice('A reserva expirou. Escolha o horário de novo.'); setStep('time') }}
        />
      )}

      {step === 'done' && confirmed && (
        <section className="flex flex-col items-center gap-4 rounded-2xl border border-tonic/40 bg-tonic-soft p-6 text-center">
          <CheckCircle2 className="size-12 text-tonic" aria-hidden />
          <h1 className="text-2xl font-extrabold">Agendamento confirmado!</h1>
          <div className="text-[15px]">
            <p className="font-bold">{confirmed.serviceName} com {confirmed.professionalName}</p>
            <p>{whenShort(confirmed.startAt, info.timezone)}</p>
            <p className="text-muted">{money(confirmed.priceCents)}, pago no local</p>
          </div>
          <p className="text-sm text-muted">Você vai receber um lembrete por WhatsApp antes do horário.</p>
          <div className="flex w-full flex-col gap-2">
            <Link to={`/b/${slug}/meus-agendamentos`} className="inline-flex h-11 items-center justify-center rounded-lg bg-brand font-semibold text-on-brand">Ver meus agendamentos</Link>
            <Button variant="secondary" onClick={reset}>Fazer outro agendamento</Button>
          </div>
        </section>
      )}

      <footer className="mt-4 text-center text-sm text-muted">
        {step !== 'done' && <Link to={`/b/${slug}/meus-agendamentos`} className="underline">Já tem um agendamento? Veja, cancele ou remarque</Link>}
        {/* aba nova: não perde o agendamento em andamento */}
        <p className="mt-2"><a href={`/b/${slug}/termos`} target="_blank" rel="noreferrer" className="underline">Termos de uso e privacidade</a></p>
      </footer>
    </div>
  )
}

function Chip({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-full border border-line bg-surface px-3 py-1 text-sm font-medium hover:border-brand">
      {label}
    </button>
  )
}

function ChoiceCard({ title, detail, onClick }: { title: string; detail: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 text-left transition-all duration-150 hover:border-brand hover:shadow-sm active:scale-[0.99]">
      <span>
        <span className="block font-bold">{title}</span>
        <span className="block text-sm text-muted">{detail}</span>
      </span>
      <ChevronRight className="size-4 text-muted" aria-hidden />
    </button>
  )
}

function DetailsStep({ item, slot, professionalId, professionalName, onHeld, onSlotTaken }: {
  item: PublicItem
  slot: PickedSlot
  /** null = sem preferência: o rodízio decide na reserva. */
  professionalId: string | null
  professionalName: string
  onHeld: (hold: HoldResponse, consents: ConsentChoice) => void
  onSlotTaken: (message: string) => void
}) {
  const { slug, info } = usePublic()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const legal = useLegal()
  const [transactionalConsent, setTransactionalConsent] = useState(false)
  const [marketingConsent, setMarketingConsent] = useState(false)
  const [errors, setErrors] = useState<{ name?: string; email?: string; phone?: string; consent?: string }>({})
  const [submitting, setSubmitting] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    if (name.trim().length < 2) next.name = 'Informe seu nome'
    if (!isEmail(email)) next.email = 'Informe um e-mail válido'
    if (phone.replace(/\D/g, '').length < 10) next.phone = 'Informe o celular com DDD'
    if (!transactionalConsent) next.consent = 'Para agendar, marque que aceita receber as mensagens sobre o seu agendamento'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    const consents = { transactionalConsent, marketingConsent }
    setSubmitting(true)
    setFailure(null)
    try {
      // aqui o consentimento só serve para a API recusar cedo: ele é gravado na confirmação com o código
      onHeld(await publicApi.hold(slug, {
        itemId: item.id, professionalId, at: slot.localStart, name: name.trim(), email: email.trim(), phone, ...consents,
      }), consents)
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) onSlotTaken(error.message)
      else setFailure(error)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <h1 className="text-2xl font-extrabold">Seus dados</h1>
      <div className="rounded-xl border border-line bg-surface p-4 text-[15px]">
        <p className="font-bold">{item.name}{professionalId ? ` com ${professionalName}` : ', profissional definido ao reservar'}</p>
        <p>{whenShort(slot.startAt, info.timezone)}</p>
      </div>
      <TextField label="Nome" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" />
      <TextField label="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} autoComplete="email" inputMode="email" />
      <TextField
        label="Celular com WhatsApp" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} error={errors.phone}
        hint="Enviamos um código por WhatsApp para confirmar que o número é seu." autoComplete="tel" inputMode="tel" placeholder="(15) 99999-0000"
      />
      {legal.isPending && <Spinner />}
      {legal.isError && <ErrorNote error={legal.error} onRetry={() => legal.refetch()} />}
      {legal.data && (
        <fieldset className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
          <legend className="px-1 text-sm font-medium text-ink/80">Autorizações</legend>
          <CheckField
            label={legal.data.transactionalConsent.text} hint="Necessário para agendar." error={errors.consent}
            checked={transactionalConsent} onChange={(e) => setTransactionalConsent(e.target.checked)}
          />
          <CheckField
            label={legal.data.marketingConsent.text} hint="Opcional. Seu agendamento não depende disso."
            checked={marketingConsent} onChange={(e) => setMarketingConsent(e.target.checked)}
          />
          <a href={`/b/${slug}/termos`} target="_blank" rel="noreferrer" className="text-sm font-medium underline">Ler os termos de uso e a política de privacidade</a>
        </fieldset>
      )}
      {!legal.data && errors.consent && <p role="alert" className="text-sm text-pole">{errors.consent}</p>}
      {failure !== null && <ErrorNote error={failure} />}
      <Button type="submit" size="lg" loading={submitting}>Reservar e receber o código</Button>
      <p className="text-center text-sm text-muted">Seu horário fica reservado por 10 minutos.</p>
    </form>
  )
}

function CodeStep({ hold, consents, onConfirmed, onExpired, onBlocked }: {
  hold: HoldResponse
  consents: ConsentChoice
  onConfirmed: (appointment: PublicAppointment) => void
  onExpired: () => void
  onBlocked: () => void
}) {
  const { slug } = usePublic()
  const [remaining, setRemaining] = useState(() => secondsUntil(hold.holdExpiresAt!))
  const [code, setCode] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [resending, setResending] = useState(false)
  const [resentOk, setResentOk] = useState(false)

  useEffect(() => {
    const timer = setInterval(() => setRemaining(secondsUntil(hold.holdExpiresAt!)), 1000)
    return () => clearInterval(timer)
  }, [hold.holdExpiresAt])

  useEffect(() => {
    if (resendCooldown <= 0) return
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [resendCooldown])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (code.length !== 6) return
    setSubmitting(true)
    setFailure(null)
    try {
      const result = await publicApi.confirm(slug, hold.appointmentId, code, consents)
      onConfirmed(result.appointment)
    } catch (error) {
      if (error instanceof ApiError && error.status === 410) onExpired()
      else {
        if (error instanceof ApiError && error.status === 409) onBlocked()
        setFailure(error)
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function resend() {
    setResending(true)
    setResentOk(false)
    try {
      await publicApi.resendCode(slug, hold.appointmentId)
      setCode('')
      setResentOk(true)
      setResendCooldown(60)
    } catch {
      // silent — backend unavailability is rare; user can retry
    } finally {
      setResending(false)
    }
  }

  const expired = remaining === 0
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <h1 className="text-2xl font-extrabold">Digite o código</h1>
      <p className="text-[15px] text-muted">Enviamos um código de 6 números para o seu WhatsApp. Ele confirma que o celular é seu.</p>
      <div className={clsx('flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold', expired ? 'bg-pole-soft text-pole' : 'bg-brass-soft text-[#7a5d12]')}>
        <Timer className="size-4" aria-hidden />
        {expired ? 'A reserva expirou' : `Seu horário está reservado por mais ${countdown(remaining)}`}
      </div>
      <TextField
        label="Código de 6 números" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="text-center font-display text-2xl tracking-[0.4em]" disabled={expired}
      />
      {resentOk && <p className="text-sm text-tonic">Novo código enviado para o seu WhatsApp.</p>}
      {failure !== null && <ErrorNote error={failure} />}
      {expired ? (
        <Button size="lg" onClick={onExpired}>Escolher o horário de novo</Button>
      ) : (
        <>
          <Button type="submit" size="lg" loading={submitting} disabled={code.length !== 6}>Confirmar agendamento</Button>
          <Button type="button" variant="ghost" loading={resending} disabled={resendCooldown > 0} onClick={resend}>
            {resendCooldown > 0 ? `Reenviar código (${resendCooldown}s)` : 'Reenviar código'}
          </Button>
        </>
      )}
    </form>
  )
}
