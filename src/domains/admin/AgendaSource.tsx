import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError } from '../../api/client'
import { integrationApi, professionalApi } from '../../api/staff'
import type { AgendaSource, AgendaSourceKind } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { ErrorNote, Spinner } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { dateOf, dayMonthYear } from '../../lib/time'

export const SOURCE_LABEL: Record<AgendaSourceKind, string> = {
  GOOGLE: 'Google Agenda conectado',
  INTERNAL: 'Somente agenda interna da Temlina',
  NONE: 'Nenhuma agenda definida',
}

/** Selo de quem pode receber agendamentos pelo link, pelo rodízio e pelo WhatsApp, com o motivo. */
export function Eligibility({ eligible, reason }: { eligible: boolean; reason: string }) {
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
      <Badge tone={eligible ? 'good' : 'bad'}>{eligible ? 'Elegível' : 'Inelegível'}</Badge>
      {reason}
    </p>
  )
}

export function sourceReason(active: boolean, source: AgendaSourceKind): string {
  if (!active) return 'Inativo: não recebe agendamentos.'
  return source === 'NONE' ? 'Fora do link público: nenhuma agenda definida.' : SOURCE_LABEL[source]
}

/** De onde vêm os compromissos do profissional. Sem fonte definida ele não aparece no link público. */
export function AgendaSourceSection({ id }: { id: string }) {
  const { me, tenant } = useAuth()
  const tenantId = me.tenantId
  // conectar e desconectar o Google vale só para quem está logado
  const mine = id === me.professionalId
  const toast = useToast()
  const queryClient = useQueryClient()
  const [confirm, setConfirm] = useState<'declare' | 'revoke' | 'google' | null>(null)
  const key = ['agenda-source', tenantId, id]
  const query = useQuery({ queryKey: key, queryFn: () => professionalApi.agendaSource(id) })

  function refresh() {
    setConfirm(null)
    for (const k of [key, ['professional', tenantId, id], ['professionals', tenantId], ['rotation', tenantId], ['readiness']]) {
      queryClient.invalidateQueries({ queryKey: k })
    }
  }
  const done = (text: string) => (data: AgendaSource | void) => {
    if (data) queryClient.setQueryData(key, data)
    toast.success(text)
    refresh()
  }
  const declare = useMutation({
    mutationFn: () => professionalApi.declareInternal(id),
    onSuccess: done('Agenda interna declarada. O profissional já pode receber agendamentos.'),
    onError: (e) => {
      toast.error(e instanceof ApiError && e.status === 409
        ? new Error('O Google Agenda está conectado. Desconecte o Google antes de declarar a agenda interna.') : e)
      refresh()
    },
  })
  const revoke = useMutation({ mutationFn: () => professionalApi.revokeInternal(id), onSuccess: done('Declaração revogada.'), onError: toast.error })
  const disconnect = useMutation({ mutationFn: integrationApi.googleDisconnect, onSuccess: done('Google Agenda desconectado.'), onError: toast.error })

  async function connectGoogle() {
    try {
      window.location.href = await integrationApi.googleConnect()
    } catch (e) {
      toast.error(e)
    }
  }

  const data = query.data
  const who = mine ? 'você' : 'este profissional'
  return (
    <section aria-labelledby="agenda-source-title" className="max-w-md rounded-xl border border-line bg-surface p-4">
      <h2 id="agenda-source-title" className="font-bold">Fonte da agenda</h2>
      <p className="mt-1 text-sm text-muted">De onde vêm os compromissos que bloqueiam horários. Sem escolher uma opção, {who} não aparece no link público.</p>
      {query.isPending && <Spinner />}
      {query.isError && <div className="mt-3"><ErrorNote error={query.error} onRetry={() => query.refetch()} /></div>}
      {data && (
        <>
          <p className="mt-3 flex flex-wrap items-center gap-2 font-semibold">
            <Badge tone={data.eligible ? 'good' : 'bad'}>{data.eligible ? 'Elegível' : 'Inelegível'}</Badge>
            {SOURCE_LABEL[data.source]}
          </p>

          {data.source === 'NONE' && (
            <p role="alert" className="mt-3 rounded-lg bg-pole-soft p-3 text-sm text-pole">
              Nenhuma fonte definida: {who} não aparece no link público, no rodízio nem no WhatsApp. Escolha uma das opções abaixo.
            </p>
          )}
          {data.source === 'INTERNAL' && (
            <p className="mt-2 text-sm text-muted">
              {data.internalDeclaredAt && `Declarado em ${dayMonthYear(dateOf(data.internalDeclaredAt, tenant.timezone))}. `}
              Compromissos marcados fora da Temlina não bloqueiam horários.
            </p>
          )}
          {data.source === 'GOOGLE' && (
            <p className="mt-2 text-sm text-muted">
              Os compromissos do Google Agenda bloqueiam os horários aqui. Para usar somente a agenda interna da Temlina, desconecte o Google antes.
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            {data.googleConnected
              ? mine && <Button size="sm" variant="secondary" onClick={() => setConfirm('google')}>Desconectar Google Agenda</Button>
              : (
                <>
                  {mine && <Button size="sm" variant={data.source === 'NONE' ? 'primary' : 'secondary'} onClick={connectGoogle}>Conectar Google Agenda</Button>}
                  {data.source === 'NONE' && <Button size="sm" variant="secondary" onClick={() => setConfirm('declare')}>Uso somente a agenda interna</Button>}
                  {data.source === 'INTERNAL' && <Button size="sm" variant="ghost" onClick={() => setConfirm('revoke')}>Revogar declaração</Button>}
                </>
              )}
          </div>
          {!mine && (
            <p className="mt-3 text-sm text-muted">
              {data.googleConnected ? 'Só o próprio profissional desconecta o Google' : 'Para conectar o Google Agenda, o profissional entra'} com o login dele, em Meus horários, aba Perfil.
            </p>
          )}
        </>
      )}

      <ConfirmDialog open={confirm === 'declare'} title="Usar somente a agenda interna da Temlina?" confirmLabel="Confirmo, uso somente a Temlina"
        loading={declare.isPending} onConfirm={() => declare.mutate()} onCancel={() => setConfirm(null)}>
        Compromissos marcados fora da Temlina (Google Agenda, caderno ou outro aplicativo) <strong>não bloqueiam horários</strong>.
        Um cliente pode agendar em um horário em que {who} já tem outro compromisso.
      </ConfirmDialog>
      <ConfirmDialog open={confirm === 'revoke'} title="Revogar a declaração de agenda interna?" confirmLabel="Revogar" danger
        loading={revoke.isPending} onConfirm={() => revoke.mutate()} onCancel={() => setConfirm(null)}>
        Sem uma fonte definida, {who} sai do link público, do rodízio e do WhatsApp até conectar o Google Agenda ou declarar de novo.
        Os agendamentos já marcados continuam valendo.
      </ConfirmDialog>
      <ConfirmDialog open={confirm === 'google'} title="Desconectar o Google Agenda?" confirmLabel="Desconectar" danger
        loading={disconnect.isPending} onConfirm={() => disconnect.mutate()} onCancel={() => setConfirm(null)}>
        Depois de desconectar, você sai do link público até declarar que usa somente a agenda interna da Temlina ou conectar o Google de novo.
        Os agendamentos já marcados continuam valendo.
      </ConfirmDialog>
    </section>
  )
}
