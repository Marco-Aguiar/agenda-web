import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface Props { children: ReactNode }
interface State { error: Error | null }

/** Envia o erro ao coletor de VITE_ERROR_REPORT_URL (pública, sem segredo). Sem a variável, não envia nada. */
function report(error: Error, componentStack?: string | null) {
  const url = import.meta.env.VITE_ERROR_REPORT_URL
  if (!url) return
  // no-cors + texto: não exige CORS no coletor. Só o pathname: a query pode ter token de redefinição de senha.
  fetch(url, {
    method: 'POST', mode: 'no-cors', credentials: 'omit', keepalive: true,
    body: JSON.stringify({
      message: error.message, stack: error.stack, componentStack,
      path: window.location.pathname, at: new Date().toISOString(),
    }),
  }).catch(() => {})
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack)
    report(error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-8 text-center">
          <h1 className="font-display text-3xl font-bold">Algo deu errado</h1>
          <p className="max-w-sm text-muted">Recarregue a página. Se o problema continuar, fale com o estabelecimento.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-11 rounded-lg border border-line bg-surface px-5 font-semibold hover:bg-line/40"
          >
            Recarregar
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
