import { describe, expect, it } from 'vitest'
import {
  addDays, addMinutesLocal, timeOptions, clockToMinutes, countdown, dateLong, dateOf, localDateTime, minutesToClock, timeOf, todayIn, weekdayOf, whenShort,
} from './time'
import { centsToReais, formatPhone, isEmail, maskPhone, money, reaisToCents, whatsappLink } from './format'
import { isHexColor, readableOn } from './color'
import { easter, isNationalHoliday } from './holidays'

describe('time', () => {
  it('soma dias atravessando mês e ano', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })

  it('dia da semana', () => {
    expect(weekdayOf('2027-01-12')).toBe(2) // terça
    expect(weekdayOf('2027-01-17')).toBe(0) // domingo
  })

  it('usa o fuso do estabelecimento para saber "hoje"', () => {
    const instant = new Date('2027-01-12T01:30:00Z') // em São Paulo ainda é dia 11 (22:30)
    expect(todayIn('America/Sao_Paulo', instant)).toBe('2027-01-11')
    expect(todayIn('UTC', instant)).toBe('2027-01-12')
  })

  it('hora e data de um instante no fuso', () => {
    expect(timeOf('2027-01-12T13:00:00Z', 'America/Sao_Paulo')).toBe('10:00')
    expect(dateOf('2027-01-12T01:30:00Z', 'America/Sao_Paulo')).toBe('2027-01-11')
    expect(whenShort('2027-01-12T13:30:00Z', 'America/Sao_Paulo')).toBe('ter, 12/01 às 10:30')
  })

  it('data por extenso em português', () => {
    expect(dateLong('2027-01-12')).toBe('terça-feira, 12 de janeiro')
  })

  it('relógio e minutos', () => {
    expect(minutesToClock(570)).toBe('09:30')
    expect(minutesToClock(1440)).toBe('24:00')
    expect(clockToMinutes('09:30')).toBe(570)
    expect(clockToMinutes('9:05')).toBe(545)
    expect(clockToMinutes('24:00')).toBeNull()
    expect(clockToMinutes('abc')).toBeNull()
  })

  it('monta o formato da API', () => {
    expect(localDateTime('2027-01-12', '10:00')).toBe('2027-01-12T10:00')
  })

  it('soma minutos a uma hora local', () => {
    expect(addMinutesLocal('2027-01-12T10:30', 1)).toBe('2027-01-12T10:31')
    expect(addMinutesLocal('2027-01-12T23:59', 2)).toBe('2027-01-13T00:01')
    expect(addMinutesLocal('2026-12-31T23:30', 60)).toBe('2027-01-01T00:30')
  })

  it('opções de horário', () => {
    expect(timeOptions(540, 720)).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00', '11:30'])
    expect(timeOptions(540, 560)).toEqual([])
  })

  it('contagem regressiva', () => {
    expect(countdown(600)).toBe('10:00')
    expect(countdown(65)).toBe('01:05')
  })
})

describe('format', () => {
  it('dinheiro em reais', () => {
    expect(money(4000).replace(/\s/g, ' ')).toBe('R$ 40,00')
    expect(money(750).replace(/\s/g, ' ')).toBe('R$ 7,50')
  })

  it('converte reais digitados em centavos', () => {
    expect(reaisToCents('40')).toBe(4000)
    expect(reaisToCents('40,5')).toBe(4050)
    expect(reaisToCents('R$ 1.234,50')).toBe(123450)
    expect(reaisToCents('12.5')).toBe(1250)
    expect(reaisToCents('')).toBeNull()
    expect(reaisToCents('abc')).toBeNull()
    expect(reaisToCents('-3')).toBeNull()
    expect(centsToReais(4050)).toBe('40,50')
  })

  it('celular', () => {
    expect(formatPhone('+5515999990000')).toBe('(15) 99999-0000')
    expect(formatPhone('+551533334444')).toBe('(15) 3333-4444')
    expect(formatPhone('+14155550123')).toBe('+14155550123')
    expect(maskPhone('15999990000')).toBe('(15) 99999-0000')
    expect(maskPhone('1599')).toBe('(15) 99')
    expect(maskPhone('abc')).toBe('')
    expect(whatsappLink('+5515999990000')).toBe('https://wa.me/5515999990000')
  })

  it('e-mail', () => {
    expect(isEmail('a@b.com')).toBe(true)
    expect(isEmail('a@b')).toBe(false)
    expect(isEmail('a b@c.com')).toBe(false)
  })
})

describe('color', () => {
  it('texto claro sobre fundo escuro e vice-versa', () => {
    expect(readableOn('#14213D')).toBe('#FFFFFF')
    expect(readableOn('#F59E0B')).toBe('#14213D')
    expect(readableOn('#FFFFFF')).toBe('#14213D')
    expect(readableOn(null)).toBe('#FFFFFF')
    expect(readableOn('azul')).toBe('#FFFFFF')
  })

  it('valida cor hexadecimal', () => {
    expect(isHexColor('#1F2937')).toBe(true)
    expect(isHexColor('#123')).toBe(false)
    expect(isHexColor(null)).toBe(false)
  })
})

describe('feriados (iguais ao backend)', () => {
  it('páscoa', () => {
    expect(easter(2026)).toBe('2026-04-05')
    expect(easter(2027)).toBe('2027-03-28')
    expect(easter(2028)).toBe('2028-04-16')
  })

  it('feriados nacionais', () => {
    expect(isNationalHoliday('2027-09-07')).toBe(true)
    expect(isNationalHoliday('2027-11-20')).toBe(true)
    expect(isNationalHoliday('2027-03-26')).toBe(true) // Sexta-feira Santa
    expect(isNationalHoliday('2027-09-08')).toBe(false)
    expect(isNationalHoliday('2027-02-09')).toBe(false) // Carnaval é ponto facultativo
  })
})

import { copyDay, validateRanges } from './ranges'

describe('janelas semanais', () => {
  it('aceita janelas válidas', () => {
    expect(validateRanges([{ weekday: 1, startMin: 540, endMin: 720 }, { weekday: 1, startMin: 780, endMin: 1080 }])).toBeNull()
  })
  it('rejeita fim antes do início', () => {
    expect(validateRanges([{ weekday: 2, startMin: 600, endMin: 600 }])).toContain('Terça')
  })
  it('rejeita sobreposição no mesmo dia, mas não em dias diferentes', () => {
    expect(validateRanges([{ weekday: 1, startMin: 540, endMin: 720 }, { weekday: 1, startMin: 700, endMin: 800 }])).toContain('sobrepostos')
    expect(validateRanges([{ weekday: 1, startMin: 540, endMin: 720 }, { weekday: 2, startMin: 600, endMin: 800 }])).toBeNull()
  })
  it('copia um dia para outros', () => {
    const base = [{ weekday: 1, startMin: 540, endMin: 1080 }, { weekday: 2, startMin: 600, endMin: 700 }]
    const out = copyDay(base, 1, [2, 3])
    expect(out.filter((r) => r.weekday === 2)).toEqual([{ weekday: 2, startMin: 540, endMin: 1080 }])
    expect(out.filter((r) => r.weekday === 3)).toEqual([{ weekday: 3, startMin: 540, endMin: 1080 }])
    expect(out.filter((r) => r.weekday === 1)).toHaveLength(1)
  })
})
