import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { notificationApi } from '../../api/staff'
import { useAuth } from '../../auth/AuthProvider'
import { whenShort } from '../../lib/time'

export function NotificationsBell() {
  const { me, tenant } = useAuth()
  const tenantId = me.tenantId
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  const query = useQuery({ queryKey: ['notifications', tenantId], queryFn: notificationApi.list, refetchInterval: 30_000 })
  const read = useMutation({
    mutationFn: notificationApi.read,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications', tenantId] }),
  })

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const items = query.data ?? []
  const unread = items.filter((n) => !n.readAt).length

  return (
    <div ref={box} className="relative">
      <button
        type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={unread > 0 ? `Notificações, ${unread} não lidas` : 'Notificações'}
        className="relative grid size-10 place-items-center rounded-lg hover:bg-white/10"
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-pole px-1 text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-line bg-surface p-2 text-ink shadow-xl">
          <p className="px-3 py-2 text-sm font-bold">Notificações</p>
          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted">Nada por aqui ainda. Novos agendamentos e cancelamentos aparecem neste lugar.</p>
          ) : (
            <ul className="max-h-96 overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => !n.readAt && read.mutate(n.id)} className="flex w-full gap-2 rounded-lg px-3 py-2 text-left hover:bg-tile">
                    <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.readAt ? 'bg-transparent' : 'bg-pole'}`} aria-hidden />
                    <span>
                      <span className={`block text-sm ${n.readAt ? 'text-muted' : 'font-semibold'}`}>{n.message}</span>
                      <span className="block text-xs text-muted">{whenShort(n.createdAt, tenant.timezone)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
