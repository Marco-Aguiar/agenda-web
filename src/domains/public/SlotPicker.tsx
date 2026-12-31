import clsx from 'clsx'
import { CalendarDays, Clock } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { publicApi } from '../../api/public'
import type { SlotView } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { SelectField } from '../../components/ui/Field'
import { ErrorNote, Spinner } from '../../components/ui/feedback'
import { WEEKDAYS_SHORT, addDays, addMinutesLocal, dayOfMonth, localDateTime, timeOptions, todayIn, weekdayOf, whenShort } from '../../lib/time'
import { dateLong } from '../../lib/time'
import { usePublic } from './PublicShell'

interface Props {
  itemId: string
  /** null = qualquer profissional disponível */
  professionalId: string | null
  onPick: (slot: SlotView) => void
}

const DAYS_SHOWN = 21

/**
 * O cliente escolhe o dia e a hora que prefere. A API diz se está livre; se não estiver,
 * sugere os próximos horários (sempre depois do pedido).
 */
export function SlotPicker({ itemId, professionalId, onPick }: Props) {
  const { slug, info } = usePublic()
  const today = todayIn(info.timezone)
  const days = useMemo(() => Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(today, i)), [today])

  const [date, setDate] = useState(today)
  const options = useMemo(() => {
    const hours = info.hours.filter((h) => h.weekday === weekdayOf(date))
    if (hours.length === 0) return timeOptions(8 * 60, 20 * 60)
    return hours.flatMap((h) => timeOptions(h.openMin, h.closeMin))
  }, [date, info.hours])
  const [time, setTime] = useState(options[0] ?? '09:00')
  const [searchAt, setSearchAt] = useState<string | null>(null)

  // Ao trocar de dia, mantém a hora se ela existir no novo dia; senão, usa a primeira.
  useEffect(() => {
    if (!options.includes(time)) setTime(options[0] ?? '09:00')
  }, [options, time])

  const closedDay = info.hours.length > 0 && !info.hours.some((h) => h.weekday === weekdayOf(date))

  const result = useQuery({
    queryKey: ['availability', slug, itemId, professionalId, searchAt],
    queryFn: () => publicApi.availability(slug, itemId, professionalId, searchAt!),
    enabled: searchAt !== null,
    retry: false,
  })

  function search() {
    setSearchAt(localDateTime(date, time))
  }

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="day-title">
        <h2 id="day-title" className="mb-2 flex items-center gap-2 text-base font-bold">
          <CalendarDays className="size-5" aria-hidden /> Escolha o dia
        </h2>
        <div role="radiogroup" aria-labelledby="day-title" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-2">
          {days.map((d) => {
            const wd = weekdayOf(d)
            const selected = d === date
            return (
              <button
                key={d}
                role="radio"
                aria-checked={selected}
                type="button"
                onClick={() => { setDate(d); setSearchAt(null) }}
                className={clsx(
                  'flex w-16 shrink-0 flex-col items-center rounded-xl border py-2 transition',
                  selected ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface hover:border-brand/50',
                )}
              >
                <span className="text-xs font-medium">{d === today ? 'hoje' : WEEKDAYS_SHORT[wd]}</span>
                <span className="font-display text-xl font-extrabold">{dayOfMonth(d)}</span>
              </button>
            )
          })}
        </div>
        <p className="mt-1 text-sm text-muted capitalize">{dateLong(date)}</p>
        {closedDay && <p className="mt-1 text-sm text-[#7a5d12]">Normalmente o estabelecimento não abre neste dia. Vamos procurar o próximo horário livre.</p>}
      </section>

      <section className="flex items-end gap-3">
        <SelectField label="Que horas você prefere?" value={time} onChange={(e) => { setTime(e.target.value); setSearchAt(null) }} wrapperClassName="flex-1">
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
        </SelectField>
        <Button size="lg" onClick={search} icon={<Clock className="size-4" aria-hidden />}>Ver horário</Button>
      </section>

      {searchAt !== null && (
        <section aria-live="polite">
          {result.isPending && <Spinner label="Procurando horários" />}
          {result.isError && <ErrorNote error={result.error} onRetry={() => result.refetch()} />}
          {result.data && <Results showName={!!professionalId} data={result.data} onPick={onPick} onMore={(last) => setSearchAt(addMinutesLocal(last.localStart, 1))} timezone={info.timezone} />}
        </section>
      )}
    </div>
  )
}

function Results({ data, onPick, onMore, timezone, showName }: {
  showName: boolean
  data: { available: boolean; exact: SlotView | null; suggestions: SlotView[] }
  onPick: (slot: SlotView) => void
  onMore: (last: SlotView) => void
  timezone: string
}) {
  if (data.available && data.exact) {
    return (
      <div className="rounded-2xl border border-tonic/40 bg-tonic-soft p-4">
        <p className="font-bold text-tonic">Esse horário está livre!</p>
        <p className="mt-1 text-[15px]">{whenShort(data.exact.startAt, timezone)} {showName && ` com ${data.exact.professionalName}`}</p>
        <Button className="mt-3" full onClick={() => onPick(data.exact!)}>Escolher este horário</Button>
      </div>
    )
  }
  if (data.suggestions.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-4 text-[15px]">
        <p className="font-bold">Não há horários livres a partir daí</p>
        <p className="mt-1 text-muted">Tente outro dia. Só é possível agendar até 30 dias à frente.</p>
      </div>
    )
  }
  const last = data.suggestions[data.suggestions.length - 1]
  return (
    <div className="flex flex-col gap-3">
      <p className="font-bold">Esse horário não está livre. Estes são os próximos:</p>
      <ul className="flex flex-col gap-2">
        {data.suggestions.map((s) => (
          <li key={`${s.professionalId}-${s.startAt}`}>
            <button
              type="button"
              onClick={() => onPick(s)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left transition hover:border-brand"
            >
              <span className="font-semibold">{whenShort(s.startAt, timezone)}</span>
              {showName && <span className="text-sm text-muted">{s.professionalName}</span>}
            </button>
          </li>
        ))}
      </ul>
      <Button variant="secondary" onClick={() => onMore(last)}>Ver mais horários depois destes</Button>
    </div>
  )
}
