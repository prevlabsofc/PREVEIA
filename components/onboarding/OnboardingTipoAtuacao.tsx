'use client'

import type { CSSProperties, ReactNode } from 'react'
import Link from 'next/link'
import { Building2, Loader2, User } from 'lucide-react'
import type { TipoAtuacao } from '@/lib/escritorio'

type Props = {
  isLight: boolean
  saving: boolean
  error?: string | null
  precisaTermos: boolean
  aceitouTermos: boolean
  onAceitarTermos: (aceito: boolean) => void
  onEscolher: (tipo: TipoAtuacao) => void
}

/**
 * Única etapa depois do cadastro: dois cartões. O clique cria o escritório
 * e segue para o dashboard — sem formulário de nome, OAB, endereço ou plano.
 */
export function OnboardingTipoAtuacao({
  isLight,
  saving,
  error,
  precisaTermos,
  aceitouTermos,
  onAceitarTermos,
  onEscolher,
}: Props) {
  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const obsColor = isLight ? 'rgba(30,30,30,0.55)' : 'rgba(255,255,255,0.55)'
  const pageBg = isLight ? '#F7F5F0' : '#000'
  const cardBg = isLight ? '#FFFFFF' : '#141410'
  const border = isLight ? '#E8E4DA' : 'rgba(255,255,255,0.1)'
  const link = isLight ? '#A8770F' : '#D4AF37'

  function CardOpcao({
    tipo,
    icon,
    titulo,
    descricao,
  }: {
    tipo: TipoAtuacao
    icon: ReactNode
    titulo: string
    descricao: string
  }) {
    const style: CSSProperties = {
      background: cardBg,
      border: `1px solid ${border}`,
      cursor: saving ? 'wait' : 'pointer',
    }
    return (
      <button
        type="button"
        disabled={saving}
        onClick={() => onEscolher(tipo)}
        className="w-full text-left rounded-2xl p-6 transition-all disabled:opacity-60"
        style={style}
      >
        <div className="flex items-start gap-4">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-2xl flex-shrink-0"
            style={{
              background: 'rgba(212,175,55,0.12)',
              border: '1px solid rgba(212,175,55,0.28)',
            }}
          >
            {icon}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-normal" style={{ color: title }}>
              {titulo}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed" style={{ color: obsColor }}>
              {descricao}
            </p>
          </div>
        </div>
      </button>
    )
  }

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center relative overflow-y-auto px-4 py-8"
      style={{ background: pageBg }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isLight
            ? 'radial-gradient(ellipse 70% 60% at 50% 30%, rgba(168,119,15,0.06) 0%, transparent 65%)'
            : 'radial-gradient(ellipse 70% 60% at 50% 30%, rgba(212,175,55,0.1) 0%, transparent 65%)',
        }}
      />

      <div className="relative z-10 w-full max-w-2xl my-auto">
        <div className="text-center mb-8">
          <p
            className="text-xs font-semibold uppercase tracking-[0.18em] mb-3"
            style={{ color: '#D4AF37' }}
          >
            Cadastro
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight" style={{ color: title }}>
            Como você atua?
          </h1>
          <p className="mt-3 text-sm sm:text-base" style={{ color: muted }}>
            Ao escolher, criamos seu escritório e você entra direto. Nome, OAB, telefone e
            endereço podem ser completados depois, em Configurações.
          </p>
        </div>

        {precisaTermos ? (
          <label className="mb-6 flex items-start gap-2 cursor-pointer max-w-xl mx-auto">
            <input
              type="checkbox"
              checked={aceitouTermos}
              onChange={(e) => onAceitarTermos(e.target.checked)}
              style={{ marginTop: 3, accentColor: link }}
            />
            <span className="text-xs leading-relaxed" style={{ color: muted }}>
              Li e aceito os{' '}
              <Link href="/termos" target="_blank" className="font-semibold" style={{ color: link }}>
                Termos de Uso
              </Link>
              , a{' '}
              <Link
                href="/privacidade"
                target="_blank"
                className="font-semibold"
                style={{ color: link }}
              >
                Política de Privacidade
              </Link>{' '}
              e o{' '}
              <Link href="/termos#dpa" target="_blank" className="font-semibold" style={{ color: link }}>
                Acordo de Tratamento de Dados (DPA)
              </Link>
              .
            </span>
          </label>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 mb-6">
          <CardOpcao
            tipo="autonomo"
            icon={<User size={22} color="#D4AF37" />}
            titulo="Autônomo"
            descricao="Sem equipe — só você usa o Marple. O escritório leva o seu nome."
          />
          <CardOpcao
            tipo="escritorio"
            icon={<Building2 size={22} color="#D4AF37" />}
            titulo="Escritório"
            descricao="Com equipe. O nome padrão dá para editar depois em Configurações."
          />
        </div>

        {saving ? (
          <p className="mb-4 text-center text-sm inline-flex items-center justify-center gap-2 w-full" style={{ color: muted }}>
            <Loader2 size={16} className="animate-spin" color="#D4AF37" />
            Criando seu escritório…
          </p>
        ) : null}

        {error ? (
          <p className="mb-4 text-center text-sm" style={{ color: '#ef4444' }}>
            {error}
          </p>
        ) : null}
      </div>
    </div>
  )
}
