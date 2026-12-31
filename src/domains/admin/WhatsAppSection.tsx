import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { errorMessage } from '../../api/client'
import { integrationApi } from '../../api/staff'
import type { WhatsAppConnection, WhatsAppTemplate } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { usePermission } from '../../auth/usePermission'
import { Badge, type Tone } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { TextField } from '../../components/ui/Field'
import { ErrorNote, Spinner } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { loadMetaSdk, runEmbeddedSignup } from '../../lib/embeddedSignup'
import { WhatsAppManual } from './WhatsAppManual'

export function useWhatsApp() {
  const { me } = useAuth()
  return useQuery({ queryKey: ['whatsapp', me.tenantId], queryFn: integrationApi.whatsapp })
}

const TEMPLATE_STATUS: Record<string, { label: string; tone: Tone }> = {
  APPROVED: { label: 'Aprovado', tone: 'good' },
  PENDING: { label: 'Em análise', tone: 'warn' },
  REJECTED: { label: 'Recusado', tone: 'bad' },
  PAUSED: { label: 'Pausado', tone: 'warn' },
  ERROR: { label: 'Erro', tone: 'bad' },
  SIMULATED: { label: 'Simulado', tone: 'info' },
}

/** Conexão do WhatsApp Business do estabelecimento pelo fluxo oficial da Meta. Um erro aqui não afeta o resto dos Ajustes. */
export function WhatsAppSection() {
  const { me } = useAuth()
  const { can } = usePermission()
  const owner = can('tenant:write')
  const assisted = can('panel:manage')
  const toast = useToast()
  const queryClient = useQueryClient()
  const query = useWhatsApp()
  const [problem, setProblem] = useState<string>()
  const [confirmOff, setConfirmOff] = useState(false)
  const [pin, setPin] = useState('')
  const key = ['whatsapp', me.tenantId]

  const wa = query.data
  const simulatedMode = wa?.mode === 'SIMULATED'
  const signup = wa?.mode === 'REAL' && wa.signup?.appId && wa.signup.configId ? wa.signup : null
  const canOpen = simulatedMode || !!signup

  // SDK já carregado quando o dono clica: a janela da Meta abre sem ser barrada como pop-up
  useEffect(() => {
    if (owner && signup && !wa?.active) loadMetaSdk(signup).catch(() => {})
  }, [owner, signup, wa?.active])

  const applied = (text: string) => (data: WhatsAppConnection) => {
    queryClient.setQueryData(key, data)
    queryClient.invalidateQueries({ queryKey: ['whatsapp-templates'] })
    queryClient.invalidateQueries({ queryKey: ['readiness'] })
    setProblem(undefined); setConfirmOff(false); setPin('')
    if (data.active && !data.webhookError) toast.success(text)
  }
  // depois de uma falha na Meta a conexão pode ter ficado em erro no servidor: relê a situação
  const failed = (e: unknown) => { setProblem(errorMessage(e)); void query.refetch() }

  const connect = useMutation({
    mutationFn: async () => {
      setProblem(undefined)
      if (simulatedMode) {
        const id = String(Date.now())
        return integrationApi.whatsappConnect({ code: 'simulado', wabaId: id, phoneNumberId: id })
      }
      return integrationApi.whatsappConnect(await runEmbeddedSignup(signup!))
    },
    onSuccess: applied('WhatsApp conectado.'),
    onError: failed,
  })
  const retry = useMutation({
    mutationFn: () => { setProblem(undefined); return integrationApi.whatsappReconnect(pin ? { pin } : undefined) },
    onSuccess: applied('WhatsApp reconectado.'),
    onError: failed,
  })
  const disconnect = useMutation({
    mutationFn: integrationApi.whatsappDisconnect,
    onSuccess: (data) => { applied('')(data); toast.success('WhatsApp desconectado.') },
    onError: (e) => { setConfirmOff(false); failed(e) },
  })

  const busy = connect.isPending || retry.isPending
  const state: { label: string; tone: Tone } = busy ? { label: 'Conectando...', tone: 'info' }
    : !wa ? { label: 'Verificando...', tone: 'neutral' }
    : wa.active ? { label: 'Conectado', tone: 'good' }
    : wa.status === 'ERROR' ? { label: 'Erro na conexão', tone: 'bad' }
    : wa.status === 'CONNECTED' ? { label: 'Precisa reconectar', tone: 'warn' }
    : { label: 'Não conectado', tone: 'neutral' }

  return (
    <section aria-labelledby="whatsapp-title" className="mb-8 max-w-xl rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="whatsapp-title" className="text-lg font-bold">WhatsApp do estabelecimento</h2>
        <Badge tone={state.tone}>{state.label}</Badge>
        {simulatedMode && <Badge tone="warn">Modo simulado</Badge>}
      </div>
      <p className="mt-1 text-[15px] text-muted">
        É pelo número do seu estabelecimento que os clientes recebem o código de verificação, as confirmações e os lembretes.
      </p>

      {query.isPending && <Spinner />}
      {query.isError && <div className="mt-3"><ErrorNote error={query.error} onRetry={() => query.refetch()} /></div>}

      {wa && (
        <div className="mt-3 flex flex-col gap-3">
          {simulatedMode && (
            <p role="note" className="rounded-lg bg-brass-soft p-3 text-sm">
              Ambiente de testes: a conexão é simulada e nenhuma mensagem é enviada de verdade.
            </p>
          )}
          {wa.mode === 'UNAVAILABLE' && (
            <p role="alert" className="rounded-lg bg-pole-soft p-3 text-sm text-pole">
              A conexão com o WhatsApp ainda não está disponível neste ambiente. Fale com o suporte da Temlina.
            </p>
          )}
          {wa.mode === 'REAL' && !signup && (
            <p role="alert" className="rounded-lg bg-pole-soft p-3 text-sm text-pole">
              A integração com a Meta não está configurada. Fale com o suporte da Temlina.
            </p>
          )}

          {wa.status === 'CONNECTED' && (
            <p className="text-[15px]">
              Número conectado: <strong className="whitespace-nowrap">{wa.displayPhoneNumber ?? (wa.simulated ? 'número simulado' : 'não informado pela Meta')}</strong>
            </p>
          )}
          {wa.source && (wa.status === 'CONNECTED' || wa.status === 'ERROR') && (
            <p className="text-sm text-muted">Origem da conexão: <strong>{wa.source === 'MANUAL' ? 'Assistida/manual' : 'Embedded Signup'}</strong></p>
          )}
          {wa.webhookError && (
            <p role="alert" className="break-words rounded-lg bg-brass-soft p-3 text-sm">
              As mensagens podem sair, mas as respostas dos clientes e o robô podem não chegar até a assinatura de recebimento na Meta ser corrigida. Motivo: {wa.webhookError}
            </p>
          )}
          {wa.status === 'CONNECTED' && !wa.active && (
            <p role="alert" className="rounded-lg bg-brass-soft p-3 text-sm">Esta conexão não está valendo neste ambiente. Conecte o WhatsApp de novo.</p>
          )}
          {wa.status === 'ERROR' && (
            <p role="alert" className="rounded-lg bg-pole-soft p-3 text-sm text-pole">
              A conexão não foi concluída e as mensagens não estão sendo enviadas.{wa.lastError && ` Motivo: ${wa.lastError}`}
            </p>
          )}
          {!wa.active && wa.status !== 'ERROR' && wa.status !== 'CONNECTED' && canOpen && (
            <p className="text-sm text-muted">Enquanto o WhatsApp não estiver conectado, o link de agendamento fica travado.</p>
          )}
          {problem && <p role="alert" className="rounded-lg bg-pole-soft p-3 text-sm text-pole">{problem}</p>}

          {owner ? (
            <>
              {wa.status === 'ERROR' && (
                <TextField label="PIN da verificação em duas etapas (opcional)" type="password" inputMode="numeric" maxLength={6} autoComplete="off"
                  value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  hint="Só preencha se esse número já tinha um PIN de 6 dígitos no WhatsApp." />
              )}
              <div className="flex flex-wrap gap-2">
                {wa.status === 'ERROR' && <Button loading={retry.isPending} disabled={connect.isPending} onClick={() => retry.mutate()}>Tentar de novo</Button>}
                {wa.status !== 'ERROR' && wa.webhookError && <Button variant="secondary" loading={retry.isPending} disabled={connect.isPending} onClick={() => retry.mutate()}>Tentar assinatura de novo</Button>}
                {!wa.active && canOpen && (
                  <Button variant={wa.status === 'ERROR' ? 'secondary' : 'primary'} loading={connect.isPending} disabled={retry.isPending} onClick={() => connect.mutate()}>
                    {wa.status === 'NOT_CONNECTED' ? 'Conectar WhatsApp' : 'Reconectar WhatsApp'}
                  </Button>
                )}
                {(wa.status === 'CONNECTED' || wa.status === 'ERROR') && <Button variant="ghost" disabled={busy} onClick={() => setConfirmOff(true)}>Desconectar</Button>}
              </div>
              {connect.isPending && !simulatedMode && <p role="status" className="text-sm text-muted">Conclua os passos na janela da Meta que abriu. Se ela não aparecer, libere pop-ups para esta página.</p>}
            </>
          ) : (
            <p className="text-sm text-muted">Só o dono pode conectar pela Meta ou desconectar o WhatsApp.</p>
          )}

          {assisted && wa.mode !== 'UNAVAILABLE' && (
            <WhatsAppManual replacing={wa.status === 'CONNECTED'} onConnected={applied('WhatsApp conectado.')} onFailed={() => { setProblem(undefined); void query.refetch() }} />
          )}

          {wa.status === 'CONNECTED' && <Templates owner={owner} />}

          {wa.phoneNumberId && (
            <details className="text-sm text-muted">
              <summary className="cursor-pointer font-medium">Detalhes técnicos</summary>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 break-all">
                <dt>Conta do WhatsApp Business</dt><dd>{wa.wabaId ?? '–'}</dd>
                <dt>Id do número</dt><dd>{wa.phoneNumberId}</dd>
                <dt>Id da empresa na Meta</dt><dd>{wa.businessId ?? '–'}</dd>
              </dl>
            </details>
          )}
        </div>
      )}

      <ConfirmDialog open={confirmOff} title="Desconectar o WhatsApp?" confirmLabel="Desconectar" danger
        loading={disconnect.isPending} onConfirm={() => disconnect.mutate()} onCancel={() => setConfirmOff(false)}>
        Os clientes deixam de receber código de verificação, confirmações e lembretes, e o link de agendamento volta a ficar travado até você conectar de novo.
      </ConfirmDialog>
    </section>
  )
}

function Templates({ owner }: { owner: boolean }) {
  const { me } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const key = ['whatsapp-templates', me.tenantId]
  const query = useQuery({ queryKey: key, queryFn: integrationApi.whatsappTemplates })
  const sync = useMutation({
    mutationFn: integrationApi.whatsappSyncTemplates,
    onSuccess: (data: WhatsAppTemplate[]) => { queryClient.setQueryData(key, data); toast.success('Modelos de mensagem atualizados.') },
    onError: toast.error,
  })
  const list = query.data
  const approved = list?.filter((t) => t.status === 'APPROVED').length

  return (
    <div className="rounded-xl border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Modelos de mensagem</h3>
        {owner && <Button size="sm" variant="secondary" loading={sync.isPending} onClick={() => sync.mutate()}>Atualizar modelos</Button>}
      </div>
      <p className="mt-1 text-sm text-muted">A Meta aprova cada mensagem automática, o que pode levar de minutos a alguns dias. Mensagem ainda não aprovada não é enviada.</p>
      {query.isPending && <Spinner />}
      {query.isError && <div className="mt-2"><ErrorNote error={query.error} onRetry={() => query.refetch()} /></div>}
      {list && (list.length === 0 ? (
        <p className="mt-2 text-sm">Nenhum modelo criado ainda.{owner && ' Use “Atualizar modelos” para criar.'}</p>
      ) : (
        <>
          <p className="mt-2 text-sm font-medium">{approved} de {list.length} aprovados</p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {list.map((t) => {
              const status = TEMPLATE_STATUS[t.status] ?? { label: t.status, tone: 'neutral' as Tone }
              return (
                <li key={t.key} className="text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 break-words first-letter:uppercase">{t.name.replaceAll('_', ' ')}</span>
                    <span className="shrink-0 whitespace-nowrap"><Badge tone={status.tone}>{status.label}</Badge></span>
                  </div>
                  {t.lastError && <p className="text-pole">{t.lastError}</p>}
                </li>
              )
            })}
          </ul>
        </>
      ))}
    </div>
  )
}
