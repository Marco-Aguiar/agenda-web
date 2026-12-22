import { AlertTriangle, Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import clsx from 'clsx'
import { errorMessage } from '../../api/client'
import { Button } from './Button'

export function Spinner({ label = 'Carregando' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-10 text-muted">
      <Loader2 className="size-5 animate-spin" aria-hidden />
      <span className="text-sm">{label}...</span>
    </div>
  )
}

/** Mensagem de erro com o que aconteceu e, se der, como tentar de novo. */
export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-pole/30 bg-pole-soft p-4 text-sm text-pole">
      <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="flex flex-1 flex-col items-start gap-2">
        <p>{errorMessage(error)}</p>
        {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Tentar de novo</Button>}
      </div>
    </div>
  )
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-surface px-6 py-10 text-center">
      <h3 className="text-lg font-bold">{title}</h3>
      {children && <p className="max-w-sm text-[15px] text-muted">{children}</p>}
      {action}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={clsx('animate-pulse rounded-lg bg-line', className)} />
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-[15px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  )
}
