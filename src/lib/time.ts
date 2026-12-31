// Todas as datas do sistema são tratadas no fuso do estabelecimento (ex.: America/Sao_Paulo).
// "Data" = AAAA-MM-DD. "Hora local" = AAAA-MM-DDTHH:mm, o formato que a API usa em `at`.

export const WEEKDAYS_LONG = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
export const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
/** Ordem de exibição das semanas: segunda a domingo. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

const pad = (n: number) => String(n).padStart(2, '0')

/** Data de hoje no fuso informado. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  return parts // en-CA já devolve AAAA-MM-DD
}

/** Soma dias a uma data AAAA-MM-DD (sem depender de fuso). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + days))
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}

/** 0 = domingo ... 6 = sábado. */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

export function dayOfMonth(date: string): string {
  return String(Number(date.split('-')[2]))
}

/** "12/01" */
export function dayMonth(date: string): string {
  const [, m, d] = date.split('-')
  return `${d}/${m}`
}

/** "terça, 12 de janeiro" */
export function dateLong(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  )
}

/** Hora de um instante (ISO) no fuso: "10:30". */
export function timeOf(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))
}

/** Data AAAA-MM-DD de um instante (ISO) no fuso. */
export function dateOf(iso: string, timeZone: string): string {
  return todayIn(timeZone, new Date(iso))
}

/** "ter, 12/01 às 10:30" */
export function whenShort(iso: string, timeZone: string): string {
  const date = dateOf(iso, timeZone)
  return `${WEEKDAYS_SHORT[weekdayOf(date)]}, ${dayMonth(date)} às ${timeOf(iso, timeZone)}`
}

export function minutesToClock(min: number): string {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
}

/** "09:30" para 570. Devolve null se o texto não for uma hora válida. */
export function clockToMinutes(clock: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(clock.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

/** Junta data e hora no formato que a API espera em `at`. */
export function localDateTime(date: string, clock: string): string {
  return `${date}T${clock}`
}

/** Quantos minutos antes do fim de um instante ISO (para contagem regressiva). */
export function secondsUntil(iso: string, now: Date = new Date()): number {
  return Math.max(0, Math.floor((new Date(iso).getTime() - now.getTime()) / 1000))
}

export function countdown(totalSeconds: number): string {
  return `${pad(Math.floor(totalSeconds / 60))}:${pad(totalSeconds % 60)}`
}

/** Soma minutos a uma hora local AAAA-MM-DDTHH:mm (sem depender de fuso). */
export function addMinutesLocal(local: string, minutes: number): string {
  const [date, clock] = local.split('T')
  const [y, mo, d] = date.split('-').map(Number)
  const [h, mi] = clock.split(':').map(Number)
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi + minutes))
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}T${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`
}

/** Opções de horário de abertura a fechamento, de 30 em 30 minutos. */
export function timeOptions(openMin: number, closeMin: number, step = 30): string[] {
  const out: string[] = []
  for (let m = openMin; m + step <= closeMin; m += step) out.push(minutesToClock(m))
  return out
}

/** Converte data+hora local do estabelecimento para instante ISO (UTC) que a API espera em startAt. */
export function zonedLocalToInstant(date: string, clock: string, timeZone: string): string {
  const [y, mo, d] = date.split('-').map(Number)
  const [h, mi] = clock.split(':').map(Number)
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(new Date(guess))
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0)
  const shownAsUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'))
  return new Date(guess + (guess - shownAsUtc)).toISOString()
}

/** "12/01/2027" */
export function dayMonthYear(date: string): string {
  return `${dayMonth(date)}/${date.slice(0, 4)}`
}

export type Period = 'today' | 'week' | 'month'

/** Início e fim, inclusive. A semana vai de segunda a domingo. */
export function periodRange(period: Period, today: string): { from: string; to: string } {
  if (period === 'today') return { from: today, to: today }
  if (period === 'week') {
    const monday = addDays(today, -((weekdayOf(today) + 6) % 7))
    return { from: monday, to: addDays(monday, 6) }
  }
  const [y, m] = today.split('-').map(Number)
  return { from: `${today.slice(0, 7)}-01`, to: `${today.slice(0, 7)}-${new Date(Date.UTC(y, m, 0)).getUTCDate()}` }
}
