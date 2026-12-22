import { useQuery } from '@tanstack/react-query'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import { Link, Outlet, useLocation, useParams } from 'react-router-dom'
import { publicApi } from '../../api/public'
import type { PublicInfo } from '../../api/types'
import { ApiError } from '../../api/client'
import { ErrorNote, Skeleton } from '../../components/ui/feedback'


interface PublicCtx { slug: string; info: PublicInfo }
const Ctx = createContext<PublicCtx | null>(null)

function PublicShellSkeleton() {
  return (
    <div className="min-h-dvh" aria-busy="true">
      <div className="bg-brand shadow-md">
        <div className="h-1 bg-accent/40" />
        <div className="mx-auto flex max-w-2xl items-center gap-5 px-5 py-7">
          <Skeleton className="size-16 shrink-0 rounded-2xl" />
          <div className="flex flex-col gap-3">
            <Skeleton className="h-9 w-44" />
            <Skeleton className="h-3.5 w-52" />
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

  return (
    <Ctx.Provider value={{ slug, info }}>
      <div className="min-h-dvh">
        <header className="bg-brand text-on-brand shadow-md">
          <div className="h-1 bg-accent" aria-hidden />
          <div className="mx-auto flex max-w-2xl items-center gap-5 px-5 py-7">
            {info.logoUrl && (
              <img
                src={info.logoUrl}
                alt=""
                fetchPriority="high"
                className="size-16 shrink-0 rounded-2xl object-cover ring-2 ring-white/20 shadow-lg"
              />
            )}
            <div className="min-w-0 flex-1">
              <Link
                to={`/b/${slug}`}
                className="block font-display text-4xl font-bold leading-none tracking-tight hover:opacity-90 transition-opacity"
              >
                {info.name}
              </Link>
              {info.address && (
                <p className="mt-2 flex items-center gap-1.5 truncate text-sm font-medium opacity-55">
                  {info.address}
                </p>
              )}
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
