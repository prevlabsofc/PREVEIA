'use client'

import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ErroAvisoCard } from '@/components/erros/ErroAvisoCard'
import {
  classificarErroTela,
  obterVersaoApp,
  registrarErroAutomatico,
  reportarNoSentry,
  type RelatorioErro,
} from '@/lib/erros'

type Props = {
  children: ReactNode
  isLight?: boolean
  /** Se true, ocupa só a área de conteúdo (mantém chrome do layout). */
  inline?: boolean
}

type State = {
  relatorio: RelatorioErro | null
}

export class ErroBoundary extends Component<Props, State> {
  state: State = { relatorio: null }

  static getDerivedStateFromError(error: Error): State {
    return { relatorio: classificarErroTela(error) }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    const relatorio = this.state.relatorio || classificarErroTela(error)
    const tecnico = [
      relatorio.mensagemTecnica,
      info.componentStack
        ? String(info.componentStack).replace(/\s+/g, ' ').trim().slice(0, 120)
        : '',
    ]
      .filter(Boolean)
      .join(' | ')
      .slice(0, 200)

    const completo: RelatorioErro = {
      ...relatorio,
      mensagemTecnica: tecnico || relatorio.mensagemTecnica,
    }

    reportarNoSentry(completo, error)
    void obterVersaoApp().then((v) => {
      if (v) completo.versaoApp = v
    })
    void registrarErroAutomatico(completo)
    this.setState({ relatorio: completo })
  }

  private reset = () => {
    this.setState({ relatorio: null })
  }

  render() {
    const { children, isLight = false, inline = true } = this.props
    const { relatorio } = this.state

    if (!relatorio) return children

    return (
      <div
        className={
          inline
            ? 'flex min-h-[50vh] w-full items-center justify-center p-4 md:p-8'
            : 'flex min-h-[100dvh] w-full items-center justify-center p-4'
        }
        role="alert"
        aria-live="assertive"
      >
        <ErroAvisoCard
          relatorio={relatorio}
          isLight={isLight}
          variante="tela"
          onRetry={this.reset}
        />
      </div>
    )
  }
}
