/** R$ 40,00 */
export function money(cents: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100)
}

/** Converte o texto digitado em reais ("40", "40,5", "R$ 1.234,50") para centavos. Devolve null se for inválido. */
export function reaisToCents(text: string): number | null {
  const cleaned = text.replace(/[^\d,.-]/g, '')
  if (!cleaned) return null
  // Sem vírgula, ponto seguido de 3 dígitos é milhar ("1.000" = mil reais); senão é decimal ("40.5").
  const thousands = cleaned.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(cleaned)
  const normalized = thousands ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned
  const value = Number(normalized)
  if (!Number.isFinite(value) || value < 0) return null
  return Math.round(value * 100)
}

export function centsToReais(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',')
}

/** Celular brasileiro para exibição: (15) 99999-0000. Números de outros países ou fora do padrão voltam como vieram. */
export function formatPhone(e164: string): string {
  if (!e164.startsWith('+55')) return e164
  const local = e164.slice(3).replace(/\D/g, '')
  if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`
  if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`
  return e164
}

/** Máscara enquanto digita: só dígitos, no formato (15) 99999-0000. */
export function maskPhone(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 2) return d
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

/** Link para abrir conversa no WhatsApp com o cliente. */
export function whatsappLink(e164: string): string {
  return `https://wa.me/${e164.replace(/\D/g, '')}`
}

export function isEmail(text: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text.trim())
}
