import { Component, type ErrorInfo, type ReactNode } from 'react'

// Sem isto, um erro de render desmonta o quadro inteiro e deixa a tela preta.
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[Vexely] erro de render:', error, info.componentStack)
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" style={{ padding: 24, color: '#e6e6e6', fontFamily: 'sans-serif' }}>
        <h2>Algo deu errado no Vexely</h2>
        <pre style={{ whiteSpace: 'pre-wrap' }}>{this.state.error.message}</pre>
        <button onClick={() => location.reload()}>Recarregar</button>
      </div>
    )
  }
}
