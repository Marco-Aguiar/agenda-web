import { useQuery } from '@tanstack/react-query'
import { rotationApi } from '../../api/staff'
import { useAuth } from '../../auth/AuthProvider'
import { Badge } from '../../components/ui/Badge'
import { EmptyState, ErrorNote, Spinner } from '../../components/ui/feedback'
import { dateOf, dayMonthYear, timeOf } from '../../lib/time'
import { Eligibility } from './AgendaSource'

/** Fila do rodízio. Só dono e gerente chegam aqui (a tela Equipe já é restrita, e o backend confere). */
export function RotationPanel() {
  const { me, tenant } = useAuth()
  const tz = tenant.timezone
  const query = useQuery({ queryKey: ['rotation', me.tenantId], queryFn: rotationApi.list, staleTime: 0 })

  return (
    <>
      <ul className="mb-4 list-disc space-y-1 rounded-2xl border border-line bg-surface py-4 pl-9 pr-4 text-sm text-muted">
        <li>Cliente sem preferência entra na fila e vai para o próximo que estiver livre e fizer o serviço.</li>
        <li>Cliente que escolhe o profissional não conta.</li>
        <li>Cancelar ou remarcar não devolve a vez.</li>
        <li>Quem não pode atender no horário é pulado, sem perder o lugar.</li>
        <li>Profissional inativo ou sem agenda definida não recebe pelo rodízio.</li>
      </ul>

      {query.isPending && <Spinner />}
      {query.isError && <ErrorNote error={query.error} onRetry={() => query.refetch()} />}
      {query.data && (query.data.length === 0 ? (
        <EmptyState title="A fila está vazia">Cadastre quem atende para a fila aparecer.</EmptyState>
      ) : (
        <ol className="flex flex-col gap-3">
          {query.data.map((r) => (
            <li key={r.professionalId} className={`flex gap-4 rounded-2xl border p-4 ${r.next ? 'border-brand bg-tonic-soft' : 'border-line bg-surface'}`}>
              <p className="w-8 shrink-0 text-center font-display text-xl font-extrabold">{r.eligible ? `${r.position}º` : '–'}</p>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold">{r.professionalName}</p>
                  {r.next && <Badge tone="good">Próximo</Badge>}
                  {!r.active && <Badge tone="neutral">Inativo</Badge>}
                </div>
                <Eligibility eligible={r.eligible} reason={r.eligible ? 'Recebe pelo rodízio.' : r.active ? 'Sem agenda definida: abra o profissional, na aba Perfil.' : 'Inativo: não recebe agendamentos.'} />
                <p className="text-[15px]">{r.turns === 1 ? '1 atendimento' : `${r.turns} atendimentos`} pelo rodízio</p>
                {r.pendingHolds > 0 && <p className="text-sm text-muted">{r.pendingHolds} reserva(s) aguardando confirmação</p>}
                {r.entryCredit > 0 && <p className="text-sm text-muted">Crédito de entrada: {r.entryCredit} (para começar nivelado com a equipe)</p>}
                {r.lastTurnAt && <p className="text-sm text-muted">Último movimento na fila: {dayMonthYear(dateOf(r.lastTurnAt, tz))} às {timeOf(r.lastTurnAt, tz)}</p>}
              </div>
            </li>
          ))}
        </ol>
      ))}
    </>
  )
}
