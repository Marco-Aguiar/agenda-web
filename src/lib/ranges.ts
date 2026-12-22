import { WEEKDAYS_LONG } from './time'

export interface DayRange { weekday: number; startMin: number; endMin: number }

/** Valida janelas semanais: fim depois do início e sem sobreposição no mesmo dia. Devolve a mensagem de erro, ou null se está tudo certo. */
export function validateRanges(ranges: DayRange[]): string | null {
  for (const r of ranges) {
    if (r.endMin <= r.startMin) return `${WEEKDAYS_LONG[r.weekday]}: o fim precisa ser depois do início`
  }
  const sorted = [...ranges].sort((a, b) => a.weekday - b.weekday || a.startMin - b.startMin)
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]
    const cur = sorted[i]
    if (prev.weekday === cur.weekday && cur.startMin < prev.endMin) return `${WEEKDAYS_LONG[cur.weekday]}: há horários sobrepostos`
  }
  return null
}

/** Copia as faixas de um dia da semana para outros dias, substituindo o que havia lá. */
export function copyDay(ranges: DayRange[], from: number, to: number[]): DayRange[] {
  const source = ranges.filter((r) => r.weekday === from)
  return [...ranges.filter((r) => !to.includes(r.weekday)), ...to.flatMap((wd) => source.map((r) => ({ ...r, weekday: wd })))]
}
