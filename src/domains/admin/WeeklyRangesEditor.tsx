import { Plus, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { type DayRange, copyDay } from '../../lib/ranges'
import { WEEKDAYS_LONG, WEEK_ORDER, clockToMinutes, minutesToClock } from '../../lib/time'

interface Props {
  value: DayRange[]
  onChange: (next: DayRange[]) => void
  /** Texto do botão de cada dia sem horário */
  emptyLabel?: string
}

/** Editor de horários por dia da semana, com várias faixas por dia (ex.: 09:00-12:00 e 13:00-18:00). */
export function WeeklyRangesEditor({ value, onChange, emptyLabel = 'Não trabalha' }: Props) {
  const ofDay = (wd: number) => value.map((r, index) => ({ r, index })).filter((x) => x.r.weekday === wd)

  function update(index: number, patch: Partial<DayRange>) {
    onChange(value.map((r, i) => (i === index ? { ...r, ...patch } : r)))
  }

  function addRange(wd: number) {
    const last = ofDay(wd).at(-1)?.r
    const start = last ? Math.min(last.endMin + 60, 22 * 60) : 9 * 60
    onChange([...value, { weekday: wd, startMin: start, endMin: Math.min(start + 4 * 60, 23 * 60 + 59) }])
  }

  return (
    <div className="flex flex-col gap-3">
      {WEEK_ORDER.map((wd) => {
        const rows = ofDay(wd)
        return (
          <div key={wd} className="rounded-xl border border-line bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold">{WEEKDAYS_LONG[wd]}</p>
              {rows.length === 0 && <span className="text-sm text-muted">{emptyLabel}</span>}
              <Button size="sm" variant="ghost" icon={<Plus className="size-4" aria-hidden />} onClick={() => addRange(wd)}>
                {rows.length === 0 ? 'Adicionar horário' : 'Outra faixa'}
              </Button>
            </div>
            {rows.map(({ r, index }) => (
              <div key={index} className="mt-2 flex items-center gap-2">
                <label className="sr-only" htmlFor={`s-${wd}-${index}`}>{WEEKDAYS_LONG[wd]}: início</label>
                <input id={`s-${wd}-${index}`} type="time" value={minutesToClock(r.startMin)} step={300}
                  onChange={(e) => { const m = clockToMinutes(e.target.value); if (m !== null) update(index, { startMin: m }) }}
                  className="h-11 flex-1 rounded-lg border border-line bg-surface px-3" />
                <span className="text-muted">até</span>
                <label className="sr-only" htmlFor={`e-${wd}-${index}`}>{WEEKDAYS_LONG[wd]}: fim</label>
                <input id={`e-${wd}-${index}`} type="time" value={minutesToClock(r.endMin)} step={300}
                  onChange={(e) => { const m = clockToMinutes(e.target.value); if (m !== null) update(index, { endMin: m }) }}
                  className="h-11 flex-1 rounded-lg border border-line bg-surface px-3" />
                <button type="button" aria-label={`Remover faixa de ${WEEKDAYS_LONG[wd]}`} onClick={() => onChange(value.filter((_, i) => i !== index))}
                  className="grid size-11 shrink-0 place-items-center rounded-lg text-pole hover:bg-pole-soft">
                  <Trash2 className="size-5" aria-hidden />
                </button>
              </div>
            ))}
          </div>
        )
      })}
      <Button variant="secondary" onClick={() => onChange(copyDay(value, 1, [2, 3, 4, 5]))}>Copiar a segunda-feira para terça a sexta</Button>
    </div>
  )
}
