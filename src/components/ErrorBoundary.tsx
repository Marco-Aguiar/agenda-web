import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface Props { children: ReactNode }
interface State { error: Error | null }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack)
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
