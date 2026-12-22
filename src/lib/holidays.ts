import { addDays } from './time'

/** Domingo de Páscoa (algoritmo gregoriano anônimo). Igual ao do backend. */
export function easter(year: number): string {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

const FIXED = new Set(['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'])

/** Feriados nacionais (iguais aos do backend). Carnaval e Corpus Christi são ponto facultativo e não entram. */
export function isNationalHoliday(date: string): boolean {
  if (FIXED.has(date.slice(5))) return true
  const year = Number(date.slice(0, 4))
  return date === addDays(easter(year), -2) // Sexta-feira Santa
}
