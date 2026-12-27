import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, ExternalLink } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { tenantApi } from '../../api/staff'
import type { ReminderRule } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { usePermission } from '../../auth/usePermission'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'
import { ErrorNote, PageHeader, Spinner } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'

import { maskPhone } from '../../lib/format'
import { type DayRange, validateRanges } from '../../lib/ranges'
import { WeeklyRangesEditor } from './WeeklyRangesEditor'

export function SettingsPage() {
  const { tenant } = useAuth()
  const { can } = usePermission()
  const toast = useToast()
  const queryClient = useQueryClient()

  const [form, setForm] = useState({
    name: tenant.name, address: tenant.address ?? '', phone: tenant.phone ?? '', logoUrl: tenant.logoUrl ?? '',
    whatsappPhoneId: tenant.whatsappPhoneId ?? '', minCancelNoticeMin: String(tenant.minCancelNoticeMin), autoCompleteHours: String(tenant.autoCompleteHours),
  })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const publicUrl = `${window.location.origin}/b/${tenant.slug}`

  const save = useMutation({
    mutationFn: () => tenantApi.update({
      name: form.name.trim(), address: form.address, phone: form.phone, logoUrl: form.logoUrl.trim(),
      whatsappPhoneId: form.whatsappPhoneId.trim(),
      minCancelNoticeMin: Number(form.minCancelNoticeMin), autoCompleteHours: Number(form.autoCompleteHours),
    }),
    onSuccess: () => { toast.success('Ajustes salvos.'); queryClient.invalidateQueries({ queryKey: ['tenant'] }) },
    onError: toast.error,
  })

  function submit(e: FormEvent) {
    e.preventDefault()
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

      <section className="mb-8 overflow-hidden rounded-2xl bg-brand text-on-brand shadow-lg">
        <div className="h-1 bg-accent" aria-hidden />
        <div className="p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Link de agendamento</h2>
          <p className="mt-1 mb-4 text-sm opacity-60">Divulgue no Instagram, no WhatsApp e na entrada da loja.</p>
          <p className="mb-4 break-all rounded-xl bg-white/[0.08] px-4 py-3 font-mono text-sm ring-1 ring-white/10">{publicUrl}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="accent" icon={<Copy className="size-4" aria-hidden />} onClick={copy}>Copiar link</Button>
            <a
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-white/[0.08] px-4 text-sm font-semibold text-on-brand ring-1 ring-white/10 transition-colors duration-150 hover:bg-white/[0.15]"
            >
              <ExternalLink className="size-4" aria-hidden /> Abrir
            </a>
          </div>
        </div>
      </section>

      <fieldset disabled={!can('tenant:write')} style={{ border: 'none', padding: 0, margin: 0, minWidth: 0 }}>
      <form onSubmit={submit} className="mb-8 flex max-w-xl flex-col gap-4">
        <h2 className="text-lg font-bold">Dados do estabelecimento</h2>
        <TextField label="Nome" value={form.name} onChange={set('name')} />
        <TextField label="Endereço" value={form.address} onChange={set('address')} hint="Aparece na página de agendamento e nas respostas do WhatsApp." />
        <TextField label="Telefone de contato" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: maskPhone(e.target.value) }))} inputMode="tel" />
        <TextField label="Endereço da logo (opcional)" value={form.logoUrl} onChange={set('logoUrl')} hint="Link de uma imagem quadrada, como a foto do Instagram." inputMode="url" />

        <h2 className="mt-2 text-lg font-bold">Regras</h2>
        <TextField label="Antecedência mínima para cancelar ou remarcar (minutos)" type="number" min={0} inputMode="numeric" value={form.minCancelNoticeMin} onChange={set('minCancelNoticeMin')}
          hint="120 = 2 horas. Cancelar ou remarcar depois disso conta como falta para o cliente." />
        <TextField label="Concluir atendimentos esquecidos após (horas)" type="number" min={1} inputMode="numeric" value={form.autoCompleteHours} onChange={set('autoCompleteHours')}
          hint="Se ninguém marcar o atendimento como concluído ou falta, o sistema conclui sozinho depois desse tempo." />
        <TextField label="Número do WhatsApp Business (ID da Meta)" value={form.whatsappPhoneId} onChange={set('whatsappPhoneId')}
          hint="Deixe em branco enquanto o WhatsApp não estiver conectado. É o 'Phone number ID' do painel da Meta." />
        <Button type="submit" loading={save.isPending}>Salvar ajustes</Button>
      </form>
      </fieldset>

      <ReminderRules whatsappConnected={Boolean(tenant.whatsappPhoneId)} />

      <BusinessHours />
    </>
  )
}

const REMINDER_PRESETS: { minutesBefore: number; label: string }[] = [
  { minutesBefore: 1440, label: '24 horas antes' },
  { minutesBefore: 120, label: '2 horas antes' },
  { minutesBefore: 30, label: '30 minutos antes' },
]

function ReminderRules({ whatsappConnected }: { whatsappConnected: boolean }) {
  const { me } = useAuth()
  const { can } = usePermission()
  const tenantId = me.tenantId
  const toast = useToast()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['reminder-rules', tenantId], queryFn: tenantApi.reminderRules })
  const [rules, setRules] = useState<ReminderRule[]>([])

  useEffect(() => { if (query.data) setRules(query.data) }, [query.data])

  const save = useMutation({
    mutationFn: () => tenantApi.saveReminderRules(rules),
    onSuccess: (data) => { toast.success('Lembretes salvos.'); setRules(data); queryClient.invalidateQueries({ queryKey: ['reminder-rules', tenantId] }) },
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
      {!whatsappConnected && (
        <p role="alert" className="mb-3 rounded-lg bg-tonic-soft p-3 text-sm text-tonic">
          O WhatsApp ainda não está conectado. Você pode deixar os lembretes configurados, mas eles só serão enviados depois que o número e os modelos de mensagem estiverem ativos.
        </p>
      )}
      {query.isPending && <Spinner />}
      {query.isError && <ErrorNote error={query.error} onRetry={() => query.refetch()} />}
      {query.data !== undefined && (
        <fieldset disabled={!can('tenant:write')} style={{ border: 'none', padding: 0, margin: 0, minWidth: 0 }}>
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
        </fieldset>
      )}
    </section>
  )
}

function BusinessHours() {
  const { me } = useAuth()
  const { can } = usePermission()
  const tenantId = me.tenantId
  const toast = useToast()
  const queryClient = useQueryClient()
  const hours = useQuery({ queryKey: ['business-hours', tenantId], queryFn: tenantApi.hours })
  const [value, setValue] = useState<DayRange[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (hours.data) setValue(hours.data.map((h) => ({ weekday: h.weekday, startMin: h.openMin, endMin: h.closeMin })))
  }, [hours.data])

  const save = useMutation({
    mutationFn: () => tenantApi.saveHours(value.map((r) => ({ weekday: r.weekday, openMin: r.startMin, closeMin: r.endMin }))),
    onSuccess: () => { toast.success('Horário de funcionamento salvo.'); queryClient.invalidateQueries({ queryKey: ['business-hours', tenantId] }) },
    onError: toast.error,
  })

  return (
    <section className="max-w-xl">
      <h2 className="text-lg font-bold">Horário de funcionamento</h2>
      <p className="mb-3 text-[15px] text-muted">Aparece para os clientes e nas respostas do WhatsApp. Quem define os horários de atendimento é cada profissional.</p>
      {hours.isPending && <Spinner />}
      {hours.isError && <ErrorNote error={hours.error} onRetry={() => hours.refetch()} />}
      {hours.data && (
        <fieldset disabled={!can('tenant:write')} style={{ border: 'none', padding: 0, margin: 0, minWidth: 0 }}>
        <div className="flex flex-col gap-4">
          <WeeklyRangesEditor value={value} onChange={(v) => { setValue(v); setError(null) }} emptyLabel="Fechado" />
          {error && <p role="alert" className="text-sm text-pole">{error}</p>}
          <Button loading={save.isPending} onClick={() => { const e = validateRanges(value); setError(e); if (!e) save.mutate() }}>Salvar horário de funcionamento</Button>
        </div>
        </fieldset>
      )}
    </section>
  )
}