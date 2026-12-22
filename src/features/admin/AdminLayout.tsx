
import clsx from 'clsx'
import {
  CalendarDays,
  CheckCircle2,
  Scissors,
  Settings,
  UserCog,
  Users,
} from 'lucide-react'
import type { ComponentType } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { NotificationsBell } from './NotificationsBell'

interface NavItem {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
  end?: boolean
}

export function AdminLayout() {
  const { me, tenant, isOwner, logout } = useAuth()
  const location = useLocation()

  const items: NavItem[] = isOwner
    ? [
        {
          to: '/painel',
          label: 'Agenda',
          icon: CalendarDays,
          end: true,
        },
        {
          to: '/painel/primeiros-passos',
          label: 'Primeiros passos',
          icon: CheckCircle2,
        },
        {
          to: '/painel/clientes',
          label: 'Clientes',
          icon: Users,
        },
        {
          to: '/painel/equipe',
          label: 'Equipe',
          icon: UserCog,
        },
        {
          to: '/painel/servicos',
          label: 'Serviços',
          icon: Scissors,
        },
        {
          to: '/painel/configuracoes',
          label: 'Ajustes',
          icon: Settings,
        },
      ]
    : [
        {
          to: '/painel',
          label: 'Agenda',
          icon: CalendarDays,
          end: true,
        },
        {
          to: '/painel/clientes',
          label: 'Clientes',
          icon: Users,
        },
        {
          to: '/painel/minha-agenda',
          label: 'Meus horários',
          icon: UserCog,
        },
      ]

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="hidden bg-brand text-on-brand lg:flex lg:flex-col">
        <div className="checker h-5" aria-hidden />

        <div className="px-5 py-5">
          <p className="font-display text-xl font-extrabold leading-tight">
            {tenant.name}
          </p>

          <p className="mt-1 text-sm opacity-75">
            {me.name}
          </p>
        </div>

        <nav
          aria-label="Principal"
          className="flex flex-1 flex-col gap-1 px-3"
        >
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                clsx(
                  'flex min-h-11 items-center gap-3 rounded-lg px-3 font-semibold',
                  isActive
                    ? 'bg-white/15'
                    : 'hover:bg-white/10',
                )
              }
            >
              <item.icon className="size-5 shrink-0" aria-hidden />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          onClick={logout}
          className="m-3 h-11 rounded-lg text-left font-semibold hover:bg-white/10"
        >
          <span className="px-3">Sair</span>
        </button>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between bg-brand px-4 py-2 text-on-brand">
          <p className="truncate font-display text-lg font-extrabold lg:invisible">
            {tenant.name}
          </p>

          <div className="flex items-center gap-1">
            <NotificationsBell />

            <button
              type="button"
              onClick={logout}
              className="h-10 rounded-lg px-3 text-sm font-semibold hover:bg-white/10 lg:hidden"
            >
              Sair
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-28 pt-5 lg:pb-10">
          <div key={location.key} className="animate-page-enter">
            <Outlet />
          </div>
        </main>

        <nav
          aria-label="Principal"
          className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid border-t border-line bg-tile pt-1 lg:hidden"
          style={{
            gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
          }}
        >
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                clsx(
                  'flex min-w-0 flex-col items-center justify-center gap-0.5 py-1.5 text-xs font-semibold',
                  isActive ? 'text-brand' : 'text-muted',
                )
              }
            >
              <item.icon className="size-5 shrink-0" aria-hidden />

              <span className="truncate px-0.5"> 
                {item.label}
              </span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
