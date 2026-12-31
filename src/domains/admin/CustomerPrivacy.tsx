import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { customerApi } from '../../api/staff'
import type { ConsentRecord, Customer } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { usePermission } from '../../auth/usePermission'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'
import { ErrorNote, Spinner } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { dateOf, dayMonthYear } from '../../lib/time'

const SOURCES: Record<ConsentRecord['source'], string> = { LINK: 'pelo link', PANEL: 'pela equipe', WHATSAPP: 'pelo WhatsApp' }

function downloadJson(data: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

/** Ficha do cliente: consentimentos, se pode ser chamado para reativação, exportação e exclusão dos dados. */
export function CustomerPrivacy({ customer }: { customer: Customer }) {
  const { me, tenant } = useAuth()
  const { can } = usePermission()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [deleting, setDeleting] = useState(false)
  const [typedName, setTypedName] = useState('')
  const [reason, setReason] = useState('')

  const consents = useQuery({ queryKey: ['customer', me.tenantId, customer.id, 'consents'], queryFn: () => customerApi.consents(customer.id) })
  // mesma consulta da seção de reativação: o cache é compartilhado
  const reactivation = useQuery({ queryKey: ['customer', me.tenantId, customer.id, 'reactivation'], queryFn: () => customerApi.reactivation(customer.id) })

  const exportData = useMutation({
    mutationFn: () => customerApi.exportData(customer.id),
    onSuccess: (data) => { downloadJson(data, `dados-cliente-${customer.id}.json`); toast.success('Arquivo com os dados do cliente baixado.') },
    onError: toast.error,
  })
  const remove = useMutation({
    mutationFn: () => customerApi.anonymize(customer.id, reason.trim() || undefined),
    onSuccess: () => queryClient.invalidateQueries({ predicate: (q) => !['me', 'tenant', 'legal-acceptance', 'legal'].includes(String(q.queryKey[0])) }),
  })

  const day = (iso: string) => dayMonthYear(dateOf(iso, tenant.timezone))

  if (remove.data) {
    const n = remove.data.cancelledAppointments
    return (
      <div role="status" className="mt-4 rounded-xl bg-tonic-soft p-3 text-sm">
        <p className="font-bold">Cliente excluído.</p>
        <p>
          {n === 0 ? 'Não havia agendamento futuro.' : n === 1 ? '1 agendamento futuro foi cancelado.' : `${n} agendamentos futuros foram cancelados.`}
          {n > 0 && ' A equipe e o cliente não foram avisados: confira a agenda.'}
        </p>
      </div>
    )
  }

  function consentLine(type: ConsentRecord['type'], active: boolean) {
    const records = consents.data!.history.filter((h) => h.type === type)
    const current = records.find((h) => !h.revokedAt)
    if (active && current) return `Autorizado em ${day(current.grantedAt)}, ${SOURCES[current.source]}`
    if (active) return 'Autorizado'
    const revoked = records.find((h) => h.revokedAt)
    return revoked ? `Cancelado em ${day(revoked.revokedAt!)}` : 'Sem registro'
  }

  const c = consents.data
  const optOut = reactivation.data?.optOut
  const nameMatches = typedName.trim().toLowerCase() === customer.name.trim().toLowerCase()

  return (
    <>
      <h3 className="mb-1 mt-4 font-bold">Privacidade e consentimento</h3>
      {consents.isPending && <Spinner />}
      {consents.isError && <ErrorNote error={consents.error} onRetry={() => consents.refetch()} />}
      {c && (
        <>
          <dl className="text-sm">
            <div className="py-1">
              <dt className="font-medium">Mensagens do agendamento (código, confirmação, lembrete)</dt>
              <dd className="text-muted">{consentLine('TRANSACTIONAL', c.transactional)}</dd>
            </div>
            <div className="py-1">
              <dt className="font-medium">Contato para reativação</dt>
              <dd className="text-muted">{consentLine('MARKETING', c.marketing)}</dd>
            </div>
          </dl>
          {optOut !== undefined && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              {c.marketing && !optOut
                ? <Badge tone="good">Pode ser chamado para reativação</Badge>
                : <><Badge tone="warn">Não pode ser chamado para reativação</Badge>
                    <span className="text-muted">{optOut ? 'Pediu para não ser chamado.' : 'Ainda não autorizou esse contato. Ele pode autorizar ao agendar pelo link.'}</span></>}
            </div>
          )}
        </>
      )}

      {(can('customer:export') || can('customer:anonymize')) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {can('customer:export') && (
            <Button size="sm" variant="secondary" loading={exportData.isPending} onClick={() => exportData.mutate()}>Exportar dados (JSON)</Button>
          )}
          {can('customer:anonymize') && !deleting && (
            <Button size="sm" variant="ghost" className="text-pole" onClick={() => setDeleting(true)}>Excluir dados do cliente</Button>
          )}
        </div>
      )}

      {deleting && (
        <form className="mt-3 flex flex-col gap-3 rounded-xl border border-pole/30 bg-pole-soft p-4 text-sm"
          onSubmit={(e) => { e.preventDefault(); if (nameMatches) remove.mutate() }}>
          <p className="font-bold text-pole">Excluir os dados de {customer.name}? Não dá para desfazer.</p>
          <ul className="list-disc pl-5">
            <li>Nome, celular e e-mail são apagados. O cadastro vira "Cliente removido".</li>
            <li>Os agendamentos futuros são cancelados, sem avisar o cliente nem a equipe.</li>
            <li>Atendimentos passados, pagamentos e comissão continuam no financeiro, sem identificar a pessoa.</li>
            <li>Se a pessoa agendar de novo, nasce um cadastro novo.</li>
          </ul>
          <TextField label="Motivo (opcional)" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)}
            hint="Fica no registro de auditoria. Não escreva dados pessoais aqui." />
          <TextField label={`Para confirmar, digite o nome do cliente: ${customer.name}`} value={typedName} onChange={(e) => setTypedName(e.target.value)} autoComplete="off" />
          {remove.isError && <ErrorNote error={remove.error} />}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => { setDeleting(false); setTypedName(''); remove.reset() }}>Voltar</Button>
            <Button type="submit" variant="danger" disabled={!nameMatches} loading={remove.isPending}>Excluir definitivamente</Button>
          </div>
        </form>
      )}
    </>
  )
}
