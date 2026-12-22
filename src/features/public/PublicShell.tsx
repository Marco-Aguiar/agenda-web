import { useQuery } from '@tanstack/react-query'
import { createContext, useContext } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Link, Outlet, useLocation, useParams } from 'react-router-dom'
import { publicApi } from '../../api/public'
import type { PublicInfo } from '../../api/types'
import { ApiError } from '../../api/client'
import { ErrorNote, Skeleton } from '../../components/ui/feedback'
import { isHexColor, readableOn } from '../../lib/color'

interface PublicCtx { slug: string; info: PublicInfo }
const Ctx = createContext<PublicCtx | null>(null)

function PublicShellSkeleton() {
  return (
    <div className="min-h-dvh" aria-busy="true">
      <div className="bg-line">
        <div className="h-5" />
        <div className="mx-auto flex max-w-2xl items-center gap-4 px-5 py-5">
          <Skeleton className="size-14 shrink-0 rounded-xl" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-4 w-56" />
          </div>
        </div>
      </div>
      <main className="mx-auto max-w-2xl px-5 pt-6">
        <Skeleton className="mb-3 h-8 w-48" />
        <div className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
        </div>
      </main>
    </div>
  )
}

export function usePublic(): PublicCtx {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('usePublic precisa estar dentro de PublicShell')
  return ctx
}

/** Moldura da página pública: aplica as cores do estabelecimento e mostra o cabeçalho com o piso xadrez. */
export function PublicShell({ children }: { children?: ReactNode }) {
  const { slug = '' } = useParams()
  const location = useLocation()
  const query = useQuery({ queryKey: ['public', slug], queryFn: () => publicApi.info(slug), retry: false })

  if (query.isPending) return <PublicShellSkeleton />
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404
    return (
      <main className="mx-auto max-w-md px-5 py-16">
        {notFound ? (
          <div className="text-center">
            <h1 className="text-2xl font-extrabold">Não encontramos esta agenda</h1>
            <p className="mt-2 text-muted">Confira se o endereço do link está certo. Se o problema continuar, fale com o estabelecimento.</p>
          </div>
        ) : (
          <ErrorNote error={query.error} onRetry={() => query.refetch()} />
        )}
      </main>
    )
  }

  const info = query.data
  const brand = isHexColor(info.primaryColor) ? info.primaryColor : '#14213D'
  const accent = isHexColor(info.secondaryColor) ? info.secondaryColor : '#C9A24B'
  const style = {
    '--brand': brand,
    '--on-brand': readableOn(brand),
    '--accent': accent,
    '--on-accent': readableOn(accent),
    '--checker-dark': brand,
  } as CSSProperties

  return (
    <Ctx.Provider value={{ slug, info }}>
      <div style={style} className="min-h-dvh">
        <header className="bg-brand text-on-brand">
          <div className="checker h-5" aria-hidden />
          <div className="mx-auto flex max-w-2xl items-center gap-4 px-5 py-5">
            {info.logoUrl && <img src={info.logoUrl} alt="" fetchPriority="high" className="size-14 rounded-xl bg-surface object-cover" />}
            <div className="min-w-0">
              <Link to={`/b/${slug}`} className="block truncate font-display text-2xl font-extrabold leading-tight">{info.name}</Link>
              {info.address && <p className="truncate text-sm opacity-80">{info.address}</p>}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-2xl px-5 pb-24 pt-6">
          <div key={location.key} className="animate-page-enter">{children ?? <Outlet />}</div>
        </main>
      </div>
    </Ctx.Provider>
  )
}
