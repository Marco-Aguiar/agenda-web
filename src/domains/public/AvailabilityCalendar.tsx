import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { Ban, Check, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react'
import { useState } from 'react'
import { publicApi } from '../../api/public'
import type { PickedSlot, SlotStatus } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { ErrorNote, Spinner } from '../../components/ui/feedback'
import { WEEKDAYS_SHORT, addDays, dateLong, dayMonth, dayOfMonth, todayIn, weekdayOf } from '../../lib/time'
import { usePublic } from './PublicShell'

interface Props {
  itemId: string
  /** null = qualquer profissional disponível */
  professionalId: string | null
  onPick: (slot: PickedSlot) => void
}

const PAGE_DAYS = 14
/** A API só aceita agendar até 30 dias à frente. */
const MAX_AHEAD = 30

const STATUS: Record<SlotStatus, { label: string; legend: string; icon: typeof Check; style: string }> = {
  FREE: { label: 'Livre', legend: 'Livre', icon: Check, style: 'cursor-pointer border-tonic bg-tonic-soft text-tonic hover:bg-tonic hover:text-white' },
  BOOKED: { label: 'Ocupado', legend: 'Ocupado', icon: X, style: 'border-pole/30 bg-pole-soft text-pole' },
  PENDING: { label: 'Aguardando', legend: 'Aguardando confirmação', icon: Clock, style: 'border-brass/40 bg-brass-soft text-[#7a5d12]' },
  UNAVAILABLE: { label: 'Indisponível', legend: 'Indisponível', icon: Ban, style: 'border-line bg-ink/[0.05] text-ink/60' },
}

export function AvailabilityCalendar({ itemId, professionalId, onPick }: Props) {
  const { slug, info } = usePublic()
  const today = todayIn(info.timezone)
  const [page, setPage] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const from = addDays(today, page * PAGE_DAYS)
  const hasNext = (page + 1) * PAGE_DAYS <= MAX_AHEAD

  const query = useQuery({
    queryKey: ['calendar', slug, itemId, professionalId, from],
    queryFn: () => publicApi.calendar(slug, itemId, professionalId, from, PAGE_DAYS),
    // disponibilidade envelhece rápido: ao voltar para cá, busca de novo em vez de mostrar a antiga
    gcTime: 0,
    retry: false,
  })

  function go(next: number) {
    setPage(next)
    setPicked(null)
  }

  const days = query.data?.days ?? []
  const freeCount = (slots: { status: SlotStatus }[]) => slots.filter((s) => s.status === 'FREE').length
  const day = days.find((d) => d.date === picked) ?? days.find((d) => freeCount(d.slots) > 0) ?? days[0]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <Button size="sm" variant="secondary" aria-label="Dias anteriores" disabled={page === 0} onClick={() => go(page - 1)} icon={<ChevronLeft className="size-4" aria-hidden />} />
        <p className="text-sm font-semibold">{dayMonth(from)} a {dayMonth(addDays(from, PAGE_DAYS - 1))}</p>
        <Button size="sm" variant="secondary" aria-label="Próximos dias" disabled={!hasNext} onClick={() => go(page + 1)} icon={<ChevronRight className="size-4" aria-hidden />} />
      </div>

      {query.isPending && <Spinner label="Carregando horários" />}
      {query.isError && <ErrorNote error={query.error} onRetry={() => query.refetch()} />}

      {query.data && !days.some((d) => d.slots.length > 0) && (
        <p className="rounded-2xl border border-line bg-surface p-4 text-[15px]">Não há horários de atendimento nestes dias.</p>
      )}

      {day && days.some((d) => d.slots.length > 0) && (
        <>
          {days.every((d) => freeCount(d.slots) === 0) && (
            <p role="status" className="rounded-xl bg-brass-soft p-3 text-sm text-[#7a5d12]">
              Nenhum horário livre neste período.{hasNext ? ' Veja os próximos dias.' : ''}
            </p>
          )}

          <div role="group" aria-label="Dias" className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const free = freeCount(d.slots)
              const selected = d.date === day.date
              const summary = free === 0 ? 'sem vaga' : free === 1 ? '1 livre' : `${free} livres`
              return (
                <button
                  key={d.date}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${dateLong(d.date)}, ${summary}`}
                  onClick={() => setPicked(d.date)}
                  className={clsx(
                    'flex min-w-0 cursor-pointer flex-col items-center rounded-lg border px-0.5 py-1.5 leading-tight transition',
                    selected ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface hover:border-brand/50',
                  )}
                >
                  <span className="text-[11px] font-medium">{d.date === today ? 'hoje' : WEEKDAYS_SHORT[weekdayOf(d.date)]}</span>
                  <span className="text-lg font-extrabold">{dayOfMonth(d.date)}</span>
                  <span className={clsx('text-[10px]', !selected && (free > 0 ? 'font-semibold text-tonic' : 'text-muted'))}>{summary}</span>
                </button>
              )
            })}
          </div>

          <section aria-live="polite">
            <h2 className="mb-2 text-base font-bold first-letter:uppercase">{dateLong(day.date)}</h2>
            {freeCount(day.slots) === 0 && <p className="mb-2 text-sm text-muted">Nenhum horário livre neste dia.</p>}
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {day.slots.map((s) => {
                const { label, legend, icon: Icon, style } = STATUS[s.status]
                return (
                  <li key={s.time}>
                    <button
                      type="button"
                      disabled={s.status !== 'FREE'}
                      aria-label={`${s.time}, ${legend.toLowerCase()}`}
                      onClick={() => onPick({ startAt: s.startAt, localStart: `${day.date}T${s.time}` })}
                      className={clsx('flex min-h-14 w-full flex-col items-center justify-center rounded-lg border py-1.5 transition disabled:cursor-not-allowed', style)}
                    >
                      <span className="font-bold">{s.time}</span>
                      <span className="flex items-center gap-1 text-[11px] font-medium"><Icon className="size-3 shrink-0" aria-hidden />{label}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          <ul aria-label="Legenda" className="flex flex-wrap gap-2 text-xs">
            {Object.values(STATUS).map(({ legend, icon: Icon, style }) => (
              <li key={legend} className={clsx('flex items-center gap-1 rounded-full border px-2 py-1', style.replace(/cursor-pointer|hover:\S+/g, ''))}>
                <Icon className="size-3" aria-hidden />{legend}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
