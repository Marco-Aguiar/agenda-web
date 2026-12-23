// Guarda os tokens no navegador: um do painel (equipe) e um por estabelecimento para o cliente do link público.

import { webStorage } from '../lib/storage'

const STAFF_KEY = 'agenda.staff.token'
const customerKey = (slug: string) => `agenda.customer.${slug}`

type Listener = () => void
const listeners = new Set<Listener>()

export const staffSession = {
  get: () => webStorage.get(STAFF_KEY),
  set(token: string) {
    webStorage.set(STAFF_KEY, token)
    listeners.forEach((l) => l())
  },
  clear() {
    webStorage.remove(STAFF_KEY)
    listeners.forEach((l) => l())
  },
  subscribe(listener: Listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

export const customerSession = {
  get: (slug: string) => webStorage.get(customerKey(slug)),
  set: (slug: string, token: string) => webStorage.set(customerKey(slug), token),
  clear: (slug: string) => webStorage.remove(customerKey(slug)),
}
