/** Cor de texto legível (clara ou escura) sobre um fundo escolhido pelo estabelecimento. */
export function readableOn(hex: string | null | undefined, fallback = '#FFFFFF'): string {
  const rgb = parse(hex)
  if (!rgb) return fallback
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luminance > 0.4 ? '#14213D' : '#FFFFFF'
}

export function isHexColor(value: string | null | undefined): value is string {
  return !!value && /^#[0-9A-Fa-f]{6}$/.test(value)
}

function parse(hex: string | null | undefined): [number, number, number] | null {
  if (!isHexColor(hex)) return null
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
}
