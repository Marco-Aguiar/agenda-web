import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, ExternalLink } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { tenantApi } from '../../api/staff'
import type { ReminderRule } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'
import { ErrorNote, PageHeader, Spinner } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { isHexColor, readableOn } from '../../lib/color'
import { maskPhone } from '../../lib/format'
import { type DayRange, validateRanges } from '../../lib/ranges'
import { WeeklyRangesEditor } from './WeeklyRangesEditor'

export function SettingsPage() {
  const { tenant } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()

  const [form, setForm] = useState({
    name: tenant.name, address: tenant.address ?? '', phone: tenant.phone ?? '', logoUrl: tenant.logoUrl ?? '',
    primaryColor: tenant.primaryColor ?? '#14213D', secondaryColor: tenant.secondaryColor ?? '#C9A24B',
    whatsappPhoneId: tenant.whatsappPhoneId ?? '', minCancelNoticeMin: String(tenant.minCancelNoticeMin), autoCompleteHours: String(tenant.autoCompleteHours),
  })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const publicUrl = `${window.location.origin}/b/${tenant.slug}`

  const save = useMutation({
    mutationFn: () => tenantApi.update({
      name: form.name.trim(), address: form.address, phone: form.phone, logoUrl: form.logoUrl.trim(),
      primaryColor: form.primaryColor, secondaryColor: form.secondaryColor, whatsappPhoneId: form.whatsappPhoneId.trim(),
      minCancelNoticeMin: Number(form.minCancelNoticeMin), autoCompleteHours: Number(form.autoCompleteHours),
    }),
    onSuccess: () => { toast.success('Ajustes salvos.'); queryClient.invalidateQueries({ queryKey: ['tenant'] }) },
    onError: toast.error,
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!isHexColor(form.primaryColor) || !isHexColor(form.secondaryColor)) return toast.error(new Error('Escolha cores válidas'))
    save.mutate()
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(publicUrl)
      toast.success('Link copiado.')
    } catch {
      toast.error(new Error('Não foi possível copiar. Selecione o link e copie manualmente.'))
    }
  }

  return (
    <>
      <PageHeader title="Ajustes" subtitle="Dados do estabelecimento, cores, regras e horário de funcionamento." />

      <section className="mb-8 rounded-2xl border border-line bg-surface p-4">
        <h2 className="text-lg font-bold">Link de agendamento</h2>
        <p className="mb-3 text-[15px] text-muted">Divulgue este link no Instagram, no WhatsApp e na porta da loja.</p>
        <p className="mb-3 break-all rounded-lg bg-tile px-3 py-2.5 font-mono text-sm">{publicUrl}</p>
        <div className="flex gap-2">
          <Button variant="secondary" icon={<Copy className="size-4" aria-hidden />} onClick={copy}>Copiar link</Button>
          <a href={publicUrl} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-lg border border-line bg-surface px-4 font-semibold hover:bg-tile">
            <ExternalLink className="size-4" aria-hidden /> Abrir
          </a>
        </div>
      </section>

      <form onSubmit={submit} className="mb-8 flex max-w-xl flex-col gap-4">
        <h2 className="text-lg font-bold">Dados do estabelecimento</h2>
        <TextField label="Nome" value={form.name} onChange={set('name')} />
        <TextField label="Endereço" value={form.address} onChange={set('address')} hint="Aparece na página de agendamento e nas respostas do WhatsApp." />
        <TextField label="Telefone de contato" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: maskPhone(e.target.value) }))} inputMode="tel" />
        <TextField label="Endereço da logo (opcional)" value={form.logoUrl} onChange={set('logoUrl')} hint="Link de uma imagem quadrada, como a foto do Instagram." inputMode="url" />

        <h2 className="mt-2 text-lg font-bold">Cores da página de agendamento</h2>
        <div className="flex gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Cor principal
            <input type="color" value={isHexColor(form.primaryColor) ? form.primaryColor : '#14213D'} onChange={set('primaryColor')} className="h-11 w-24 rounded-lg border border-line bg-surface p-1" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Cor de destaque
            <input type="color" value={isHexColor(form.secondaryColor) ? form.secondaryColor : '#C9A24B'} onChange={set('secondaryColor')} className="h-11 w-24 rounded-lg border border-line bg-surface p-1" />
          </label>
        </div>
        <div className="overflow-hidden rounded-xl border border-line" aria-label="Prévia das cores">
          <div className="checker h-4" style={{ ['--checker-dark' as string]: form.primaryColor }} />
          <div className="flex items-center justify-between px-4 py-3" style={{ background: form.primaryColor, color: readableOn(form.primaryColor) }}>
            <span className="font-display text-lg font-extrabold">{form.name || 'Seu estabelecimento'}</span>
            <span className="rounded-lg px-3 py-1.5 text-sm font-semibold" style={{ background: form.secondaryColor, color: readableOn(form.secondaryColor) }}>Agendar</span>
          </div>
        </div>

        <h2 className="mt-2 text-lg font-bold">Regras</h2>
        <TextField label="Antecedência mínima para cancelar ou remarcar (minutos)" type="number" min={0} inputMode="numeric" value={form.minCancelNoticeMin} onChange={set('minCancelNoticeMin')}
          hint="120 = 2 horas. Cancelar ou remarcar depois disso conta como falta para o cliente." />
        <TextField label="Concluir atendimentos esquecidos após (horas)" type="number" min={1} inputMode="numeric" value={form.autoCompleteHours} onChange={set('autoCompleteHours')}
          hint="Se ninguém marcar o atendimento como concluído ou falta, o sistema conclui sozinho depois desse tempo." />
        <TextField label="Número do WhatsApp Business (ID da Meta)" value={form.whatsappPhoneId} onChange={set('whatsappPhoneId')}
          hint="Deixe em branco enquanto o WhatsApp não estiver conectado. É o 'Phone number ID' do painel da Meta." />
        <Button type="submit" loading={save.isPending}>Salvar ajustes</Button>
      </form>

      <ReminderRules />

      <BusinessHours />
    </>
  )
}

const REMINDER_PRESETS: { minutesBefore: number; label: string }[] = [
  { minutesBefore: 1440, label: '24 horas antes' },
  { minutesBefore: 120, label: '2 horas antes' },
  { minutesBefore: 30, label: '30 minutos antes' },
]

function ReminderRules() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['reminder-rules'], queryFn: tenantApi.reminderRules })
  const [rules, setRules] = useState<ReminderRule[]>([])

  useEffect(() => { if (query.data) setRules(query.data) }, [query.data])

  const save = useMutation({
    mutationFn: () => tenantApi.saveReminderRules(rules),
    onSuccess: (data) => { toast.success('Lembretes salvos.'); setRules(data); queryClient.invalidateQueries({ queryKey: ['reminder-rules'] }) },
    onError: toast.error,
  })

  function toggle(minutesBefore: number) {
    const exists = rules.some((r) => r.minutesBefore === minutesBefore && r.channel === 'WHATSAPP')
    setRules(exists
      ? rules.filter((r) => !(r.minutesBefore === minutesBefore && r.channel === 'WHATSAPP'))
      : [...rules, { minutesBefore, channel: 'WHATSAPP' }],
    )
  }

  return (
    <section className="mb-8 max-w-xl">
      <h2 className="text-lg font-bold">Lembretes por WhatsApp</h2>
      <p className="mb-3 text-[15px] text-muted">Enviamos mensagem automática para o cliente antes do horário.</p>
      {query.isPending && <Spinner />}
      {query.isError && <ErrorNote error={query.error} onRetry={() => query.refetch()} />}
      {query.data !== undefined && (
        <div className="flex flex-col gap-3">
          {REMINDER_PRESETS.map((p) => {
            const checked = rules.some((r) => r.minutesBefore === p.minutesBefore && r.channel === 'WHATSAPP')
            return (
              <label key={p.minutesBefore} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3">
                <input type="checkbox" checked={checked} onChange={() => toggle(p.minutesBefore)} className="size-5" />
                <span className="font-medium">{p.label}</span>
              </label>
            )
          })}
          <Button loading={save.isPending} onClick={() => save.mutate()}>Salvar lembretes</Button>
        </div>
      )}
    </section>
  )
}

function BusinessHours() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const hours = useQuery({ queryKey: ['business-hours'], queryFn: tenantApi.hours })
  const [value, setValue] = useState<DayRange[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (hours.data) setValue(hours.data.map((h) => ({ weekday: h.weekday, startMin: h.openMin, endMin: h.closeMin })))
  }, [hours.data])

  const save = useMutation({
    mutationFn: () => tenantApi.saveHours(value.map((r) => ({ weekday: r.weekday, openMin: r.startMin, closeMin: r.endMin }))),
    onSuccess: () => { toast.success('Horário de funcionamento salvo.'); queryClient.invalidateQueries({ queryKey: ['business-hours'] }) },
    onError: toast.error,
  })

  return (
    <section className="max-w-xl">
      <h2 className="text-lg font-bold">Horário de funcionamento</h2>
      <p className="mb-3 text-[15px] text-muted">Aparece para os clientes e nas respostas do WhatsApp. Quem define os horários de atendimento é cada profissional.</p>
      {hours.isPending && <Spinner />}
      {hours.isError && <ErrorNote error={hours.error} onRetry={() => hours.refetch()} />}
      {hours.data && (
        <div className="flex flex-col gap-4">
          <WeeklyRangesEditor value={value} onChange={(v) => { setValue(v); setError(null) }} emptyLabel="Fechado" />
          {error && <p role="alert" className="text-sm text-pole">{error}</p>}
          <Button loading={save.isPending} onClick={() => { const e = validateRanges(value); setError(e); if (!e) save.mutate() }}>Salvar horário de funcionamento</Button>
        </div>
      )}
    </section>
  )
}
