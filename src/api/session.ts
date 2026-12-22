// Guarda os tokens no navegador: um do painel (equipe) e um por estabelecimento para o cliente do link público.

const STAFF_KEY = 'agenda.staff.token'
const customerKey = (slug: string) => `agenda.customer.${slug}`

type Listener = () => void
const listeners = new Set<Listener>()

export const staffSession = {
  get: () => localStorage.getItem(STAFF_KEY),
  set(token: string) {
    localStorage.setItem(STAFF_KEY, token)
    listeners.forEach((l) => l())
  },
  clear() {
    localStorage.removeItem(STAFF_KEY)
    listeners.forEach((l) => l())
  },
  subscribe(listener: Listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

export const customerSession = {
  get: (slug: string) => localStorage.getItem(customerKey(slug)),
  set: (slug: string, token: string) => localStorage.setItem(customerKey(slug), token),
  clear: (slug: string) => localStorage.removeItem(customerKey(slug)),
}
