// A sessão vive em cookie HttpOnly, que o JavaScript não lê. Aqui só a limpeza do modelo antigo e o aviso de 401.

/** Apaga os tokens que versões anteriores deixaram no navegador. */
export function purgeLegacyTokens() {
  for (const key of Object.keys(localStorage)) {
    if (key === 'agenda.staff.token' || key.startsWith('agenda.customer.')) localStorage.removeItem(key)
  }
}

/** Disparado em `window` quando uma chamada do painel volta 401. */
export const UNAUTHORIZED = 'agenda:unauthorized'

/** Disparado em `window` quando o painel volta 428: o dono precisa aceitar os termos vigentes. */
export const TERMS_REQUIRED = 'agenda:terms-required'
