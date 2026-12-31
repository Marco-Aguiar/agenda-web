import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { catalogApi, integrationApi, professionalApi } from '../../api/staff'
import type { CatalogItem, ExceptionKind, Offer, WorkWindow } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { usePermission } from '../../auth/usePermission'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { SelectField, TextField } from '../../components/ui/Field'
import { EmptyState, ErrorNote, PageHeader, Spinner } from '../../components/ui/feedback'
import { Tabs } from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { centsToReais, money, reaisToCents } from '../../lib/format'
import { isNationalHoliday } from '../../lib/holidays'
import { validateRanges } from '../../lib/ranges'
import { addDays, clockToMinutes, dateLong, minutesToClock, todayIn } from '../../lib/time'
import { WeeklyRangesEditor } from './WeeklyRangesEditor'

type Tab = 'profile' | 'hours' | 'days' | 'services'

/** Configuração de um profissional. O dono abre qualquer um; o profissional abre só o próprio (Meus horários). */
export function ProfessionalPage({ own = false }: { own?: boolean }) {
  const { me } = useAuth()
  const { can } = usePermission()
  const tenantId = me.tenantId
  const params = useParams()
  const id = own ? me.professionalId : params.id
  const [tab, setTab] = useState<Tab>('hours')
  const query = useQuery({ queryKey: ['professional', tenantId, id], queryFn: () => professionalApi.get(id!), enabled: !!id })

  if (!id) return <ErrorNote error={new Error('Seu usuário ainda não está ligado a um profissional. Fale com o dono do estabelecimento.')} />
  if (query.isPending) return <Spinner />
  if (query.isError) return <ErrorNote error={query.error} onRetry={() => query.refetch()} />

  const pro = query.data
  return (
    <>
      {can('panel:manage') && !own && <Link to="/painel/equipe" className="mb-2 inline-block text-sm font-medium text-muted hover:text-ink">Voltar para a equipe</Link>}
      <PageHeader title={own ? 'Meus horários' : pro.displayName} subtitle={own ? 'Defina quando você trabalha e o que você faz.' : pro.email ?? undefined} />
      <Tabs<Tab> active={tab} onChange={setTab} tabs={[
        { id: 'hours', label: 'Horários' }, { id: 'days', label: 'Folgas e feriados' }, { id: 'services', label: 'Serviços e preços' }, { id: 'profile', label: 'Perfil' },
      ]} />
      {tab === 'profile' && <ProfileTab id={id} own={own} />}
      {tab === 'hours' && <HoursTab id={id} />}
      {tab === 'days' && <DaysTab id={id} />}
      {tab === 'services' && <ServicesTab id={id} />}
    </>
  )
}

function ProfileTab({ id, own = false }: { id: string; own?: boolean }) {
  const { me } = useAuth()
  const { can } = usePermission()
  const tenantId = me.tenantId
  const toast = useToast()
  const queryClient = useQueryClient()
  const pro = useQuery({ queryKey: ['professional', tenantId, id], queryFn: () => professionalApi.get(id) })
  const [name, setName] = useState('')
  const [buffer, setBuffer] = useState('0')
  const [step, setStep] = useState('30')
  const [active, setActive] = useState(true)

  useEffect(() => {
    if (!pro.data) return
    setName(pro.data.displayName); setBuffer(String(pro.data.bufferMin)); setStep(String(pro.data.slotStepMin)); setActive(pro.data.active)
  }, [pro.data])

  const save = useMutation({
    mutationFn: () => professionalApi.update(id, {
      displayName: name.trim(), bufferMin: Number(buffer), slotStepMin: Number(step), ...(can('professional:deactivate') ? { active } : {}),
    }),
    onSuccess: () => { toast.success('Perfil salvo.'); queryClient.invalidateQueries({ queryKey: ['professional', tenantId, id] }); queryClient.invalidateQueries({ queryKey: ['professionals', tenantId] }) },
    onError: toast.error,
  })

  if (pro.isPending) return <Spinner />
  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate() }} className="flex max-w-md flex-col gap-4">
        <TextField label="Nome que o cliente vê" value={name} onChange={(e) => setName(e.target.value)} />
        <SelectField label="Grade de horários" value={step} onChange={(e) => setStep(e.target.value)} hint="De quanto em quanto tempo um atendimento pode começar.">
          {[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>A cada {m} minutos</option>)}
        </SelectField>
        <SelectField label="Intervalo entre clientes" value={buffer} onChange={(e) => setBuffer(e.target.value)} hint="Tempo de preparo depois de cada atendimento.">
          {[0, 5, 10, 15, 20, 30].map((m) => <option key={m} value={m}>{m === 0 ? 'Sem intervalo' : `${m} minutos`}</option>)}
        </SelectField>
        {can('professional:deactivate') && (
          <label className="flex items-center gap-3 text-[15px]">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-5" />
            Atende clientes (desmarque para tirar da agenda online)
          </label>
        )}
        <Button type="submit" loading={save.isPending}>Salvar perfil</Button>
      </form>
      {can('panel:manage') && pro.data && <CommissionSection id={id} current={pro.data.commissionPercent} />}
      {own && <GoogleCalendarSection />}
    </div>
  )
}

/** Só o dono edita; o gerente apenas vê. */
function CommissionSection({ id, current }: { id: string; current: number }) {
  const { me } = useAuth()
  const { can } = usePermission()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [text, setText] = useState(String(current).replace('.', ','))
  const [error, setError] = useState<string>()

  const save = useMutation({
    mutationFn: (percent: number) => professionalApi.saveCommission(id, percent),
    onSuccess: () => {
      toast.success('Comissão salva. Vale para os próximos pagamentos confirmados.')
      queryClient.invalidateQueries({ queryKey: ['professional', me.tenantId, id] })
      queryClient.invalidateQueries({ queryKey: ['professionals', me.tenantId] })
    },
    onError: toast.error,
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    const value = /^\d{1,3}([.,]\d{1,2})?$/.test(text.trim()) ? Number(text.trim().replace(',', '.')) : NaN
    const valid = value <= 100
    setError(valid ? undefined : 'Informe um número de 0 a 100, com até 2 casas')
    if (valid) save.mutate(value)
  }

  return (
    <section className="flex max-w-md flex-col gap-3">
      <h2 className="text-lg font-bold">Comissão</h2>
      {current === 0 && (
        <p className="rounded-xl bg-brass-soft px-4 py-3 text-sm">Comissão em 0%: o pagamento confirmado vai 100% para a casa.</p>
      )}
      {can('commission:write') ? (
        <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
          <TextField label="Percentual do profissional (%)" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} error={error}
            hint="Pagamentos já confirmados não mudam." />
          <Button type="submit" loading={save.isPending}>Salvar comissão</Button>
        </form>
      ) : (
        <p className="text-[15px]">{current.toLocaleString('pt-BR')}% (só o dono altera)</p>
      )}
    </section>
  )
}

function GoogleCalendarSection() {
  const { me } = useAuth()
  const tenantId = me.tenantId
  const toast = useToast()
  const queryClient = useQueryClient()

  const status = useQuery({
    queryKey: ['google-calendar-status', tenantId],
    queryFn: () => integrationApi.googleStatus(),
  })

  const disconnect = useMutation({
    mutationFn: () => integrationApi.googleDisconnect(),
    onSuccess: () => {
      toast.success('Google Agenda desconectado.')
      queryClient.invalidateQueries({ queryKey: ['google-calendar-status', tenantId] })
    },
    onError: toast.error,
  })

  async function handleConnect() {
    try {
      const url = await integrationApi.googleConnect()
      window.location.href = url
    } catch (e) {
      toast.error(e instanceof Error ? e : new Error('Erro ao conectar com o Google'))
    }
  }

  return (
    <div className="max-w-md rounded-xl border border-line bg-surface p-4">
      <h3 className="font-bold">Google Agenda</h3>
      <p className="mt-1 text-sm text-muted">Sincronize seus agendamentos com o Google Agenda para evitar conflitos.</p>
      {status.isPending ? (
        <Spinner />
      ) : status.data?.connected ? (
        <div className="mt-3 flex items-center gap-3">
          <span className="text-sm font-medium text-tonic">Conectado</span>
          <Button size="sm" variant="secondary" loading={disconnect.isPending} onClick={() => disconnect.mutate()}>Desconectar</Button>
        </div>
      ) : (
        <Button size="sm" className="mt-3" onClick={handleConnect}>Conectar Google Agenda</Button>
      )}
    </div>
  )
}

function HoursTab({ id }: { id: string }) {
  const { me } = useAuth()
  const tenantId = me.tenantId
  const toast = useToast()
  const queryClient = useQueryClient()
  const windows = useQuery({ queryKey: ['windows', tenantId, id], queryFn: () => professionalApi.windows(id) })
  const [value, setValue] = useState<WorkWindow[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { if (windows.data) setValue(windows.data) }, [windows.data])

  const save = useMutation({
    mutationFn: () => professionalApi.saveWindows(id, value),
    onSuccess: () => { toast.success('Horários salvos.'); queryClient.invalidateQueries({ queryKey: ['windows', tenantId, id] }) },
    onError: toast.error,
  })

  if (windows.isPending) return <Spinner />
  if (windows.isError) return <ErrorNote error={windows.error} onRetry={() => windows.refetch()} />
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px] text-muted">Informe os dias e horários em que você atende. Você pode ter mais de uma faixa por dia, como a manhã e a tarde.</p>
      <WeeklyRangesEditor value={value} onChange={(v) => { setValue(v); setError(null) }} />
      {error && <p role="alert" className="text-sm text-pole">{error}</p>}
      <Button loading={save.isPending} onClick={() => { const e = validateRanges(value); setError(e); if (!e) save.mutate() }}>Salvar horários</Button>
    </div>
  )
}

function DaysTab({ id }: { id: string }) {
  const { me, tenant } = useAuth()
  const tenantId = me.tenantId
  const toast = useToast()
  const queryClient = useQueryClient()
  const today = todayIn(tenant.timezone)
  const range = { from: today, to: addDays(today, 180) }
  const list = useQuery({ queryKey: ['exceptions', tenantId, id], queryFn: () => professionalApi.exceptions(id, range.from, range.to) })

  const [day, setDay] = useState(addDays(today, 1))
  const [kind, setKind] = useState<ExceptionKind>('OFF')
  const [allDay, setAllDay] = useState(true)
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('12:00')

  const add = useMutation({
    mutationFn: () => {
      const s = allDay ? null : clockToMinutes(start)
      const e = allDay ? null : clockToMinutes(end)
      if (!allDay && (s === null || e === null || e <= s)) throw new Error('O horário final precisa ser depois do inicial')
      // Dia de trabalho sem horário usa a janela normal do dia da semana.
      return professionalApi.addException(id, { day, kind, startMin: s, endMin: e })
    },
    onSuccess: () => { toast.success(kind === 'OFF' ? 'Folga registrada.' : 'Dia de trabalho registrado.'); queryClient.invalidateQueries({ queryKey: ['exceptions', tenantId, id] }) },
    onError: toast.error,
  })
  const remove = useMutation({
    mutationFn: (exceptionId: string) => professionalApi.deleteException(id, exceptionId),
    onSuccess: () => { toast.success('Removido.'); queryClient.invalidateQueries({ queryKey: ['exceptions', tenantId, id] }) },
    onError: toast.error,
  })

  const holiday = isNationalHoliday(day)
  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); add.mutate() }} className="flex max-w-md flex-col gap-4 rounded-2xl border border-line bg-surface p-4">
        <TextField label="Dia" type="date" value={day} min={today} onChange={(e) => e.target.value && setDay(e.target.value)} />
        {holiday && kind === 'OFF' && <p className="rounded-lg bg-tonic-soft p-3 text-sm text-tonic">Este dia é feriado nacional: por padrão já não há expediente. Você só precisa marcar se for trabalhar.</p>}
        <SelectField label="O que acontece neste dia?" value={kind} onChange={(e) => setKind(e.target.value as ExceptionKind)}>
          <option value="OFF">Folga: não atendo</option>
          <option value="WORK">Vou trabalhar (útil em feriados)</option>
        </SelectField>
        <label className="flex items-center gap-3 text-[15px]">
          <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-5" />
          {kind === 'OFF' ? 'O dia todo' : 'No meu horário de sempre'}
        </label>
        {!allDay && (
          <div className="flex gap-3">
            <TextField label="Das" type="time" value={start} onChange={(e) => setStart(e.target.value)} wrapperClassName="flex-1" />
            <TextField label="Às" type="time" value={end} onChange={(e) => setEnd(e.target.value)} wrapperClassName="flex-1" />
          </div>
        )}
        <Button type="submit" loading={add.isPending}>Registrar</Button>
        <p className="text-sm text-muted">Não dá para marcar folga em horários que já têm cliente agendado. Cancele ou remarque antes.</p>
      </form>

      <section>
        <h2 className="mb-2 text-lg font-bold">Próximos 6 meses</h2>
        {list.isPending && <Spinner />}
        {list.isError && <ErrorNote error={list.error} onRetry={() => list.refetch()} />}
        {list.data && (list.data.length === 0 ? <EmptyState title="Nenhuma folga ou dia especial">Feriados nacionais já ficam sem expediente automaticamente.</EmptyState> : (
          <ul className="flex flex-col gap-2">
            {list.data.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
                <div>
                  <p className="font-semibold capitalize">{dateLong(e.day)}</p>
                  <p className="text-sm text-muted">
                    {e.kind === 'OFF' ? 'Folga' : 'Trabalha'}{' '}
                    {e.startMin === null || e.endMin === null ? (e.kind === 'OFF' ? 'o dia todo' : 'no horário de sempre') : `das ${minutesToClock(e.startMin)} às ${minutesToClock(e.endMin)}`}
                  </p>
                </div>
                <button type="button" aria-label="Remover" onClick={() => remove.mutate(e.id)} className="grid size-10 place-items-center rounded-lg text-pole hover:bg-pole-soft">
                  <Trash2 className="size-5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ))}
      </section>
    </div>
  )
}

interface Row { include: boolean; duration: string; price: string }

function ServicesTab({ id }: { id: string }) {
  const { me } = useAuth()
  const tenantId = me.tenantId
  const toast = useToast()
  const queryClient = useQueryClient()
  const catalog = useQuery({ queryKey: ['catalog', tenantId], queryFn: catalogApi.list })
  const offers = useQuery({ queryKey: ['offers', tenantId, id], queryFn: () => professionalApi.offers(id) })
  const [rows, setRows] = useState<Record<string, Row>>({})
  const [error, setError] = useState<string | null>(null)

  const items = useMemo(() => (catalog.data ?? []).filter((i) => i.active), [catalog.data])

  useEffect(() => {
    if (!offers.data) return
    const next: Record<string, Row> = {}
    for (const o of offers.data) next[o.serviceId] = { include: o.active, duration: String(o.durationMin), price: centsToReais(o.priceCents) }
    setRows(next)
  }, [offers.data])

  const row = (item: CatalogItem): Row => rows[item.id] ?? { include: false, duration: '30', price: '' }
  const patch = (item: CatalogItem, p: Partial<Row>) => setRows((r) => ({ ...r, [item.id]: { ...row(item), ...p } }))

  const save = useMutation({
    mutationFn: () => {
      const payload: Offer[] = []
      for (const item of items) {
        const r = row(item)
        if (!r.include) continue
        const cents = reaisToCents(r.price)
        const duration = Number(r.duration)
        if (cents === null) throw new Error(`Informe o preço de "${item.name}"`)
        if (!Number.isInteger(duration) || duration < 5 || duration > 600) throw new Error(`A duração de "${item.name}" deve ficar entre 5 e 600 minutos`)
        payload.push({ serviceId: item.id, durationMin: duration, priceCents: cents, active: true })
      }
      return professionalApi.saveOffers(id, payload)
    },
    onSuccess: () => { toast.success('Serviços salvos.'); setError(null); queryClient.invalidateQueries({ queryKey: ['offers', tenantId, id] }) },
    onError: (e) => setError(e instanceof Error ? e.message : 'Não foi possível salvar'),
  })

  if (catalog.isPending || offers.isPending) return <Spinner />
  if (catalog.isError) return <ErrorNote error={catalog.error} onRetry={() => catalog.refetch()} />
  if (offers.isError) return <ErrorNote error={offers.error} onRetry={() => offers.refetch()} />
  if (items.length === 0) return <EmptyState title="Ainda não há serviços cadastrados">O dono do estabelecimento cadastra os serviços e combos na aba Serviços. Depois, cada profissional define aqui o preço e a duração dele.</EmptyState>

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[15px] text-muted">Marque o que você faz e informe a duração e o preço de cada um. Eles podem ser diferentes de outro profissional.</p>
      {items.map((item) => {
        const r = row(item)
        return (
          <div key={item.id} className="rounded-xl border border-line bg-surface p-4">
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={r.include} onChange={(e) => patch(item, { include: e.target.checked })} className="size-5" />
              <span className="font-bold">{item.name}</span>
              {item.kind === 'COMBO' && <Badge tone="info">Combo</Badge>}
            </label>
            {item.kind === 'COMBO' && item.parts.length > 0 && <p className="ml-8 text-sm text-muted">{item.parts.map((p) => p.name).join(' + ')}</p>}
            {r.include && (
              <div className="mt-3 flex gap-3">
                <TextField label="Duração (min)" type="number" inputMode="numeric" min={5} max={600} value={r.duration} onChange={(e) => patch(item, { duration: e.target.value })} wrapperClassName="flex-1" />
                <TextField label="Preço (R$)" inputMode="decimal" value={r.price} onChange={(e) => patch(item, { price: e.target.value })} placeholder="40,00" wrapperClassName="flex-1"
                  hint={reaisToCents(r.price) !== null ? money(reaisToCents(r.price)!) : undefined} />
              </div>
            )}
          </div>
        )
      })}
      {error && <p role="alert" className="text-sm text-pole">{error}</p>}
      <Button loading={save.isPending} onClick={() => save.mutate()}>Salvar serviços</Button>
    </div>
  )
}
