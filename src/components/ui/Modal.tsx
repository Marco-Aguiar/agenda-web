
import { X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'

interface Props {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

/** Janela sobreposta: folha embaixo no celular, centralizada no computador. */
export function Modal({ open, title, onClose, children, footer }: Props) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  // Mantém a referência da função atualizada sem reiniciar
  // o efeito responsável pelo foco e pelos eventos do modal.
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return

    const previous = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current()
      }
    }

    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'

    panel.current?.focus()

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow

      if (previous?.isConnected) {
        previous.focus()
      }
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onCloseRef.current()
        }
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="animate-modal-enter flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-surface shadow-2xl outline-none ring-1 ring-black/[0.04] sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-lg font-bold">
            {title}
          </h2>

          <button
            type="button"
            onClick={() => onCloseRef.current()}
            aria-label="Fechar"
            className="grid size-9 place-items-center rounded-lg hover:bg-ink/5"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {children}
        </div>

        {footer && (
          <div className="safe-bottom flex flex-col-reverse gap-2 border-t border-line px-5 pt-3 sm:flex-row sm:justify-end">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
