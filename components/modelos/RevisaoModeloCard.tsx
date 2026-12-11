'use client'

/**
 * Card "Revisão do modelo" — achados por gravidade com aprovação explícita.
 * A IA nunca corrige sozinha: só após Corrigir / Corrigir todos / etc.
 */

import { AlertTriangle, Check, EyeOff, Loader2, ShieldAlert, SpellCheck } from 'lucide-react'
import {
  LABEL_GRAVIDADE,
  MSG_REVISAO_SEM_PROBLEMAS,
  corGravidade,
  type GravidadeRevisaoModelo,
  type ItemRevisaoModelo,
} from '@/lib/modelos-pessoais/client'

type Props = {
  itens: ItemRevisaoModelo[]
  semProblemas?: boolean
  mensagemVazia?: string | null
  loading?: boolean
  busy?: boolean
  isLight?: boolean
  /** Esconde ações em massa (modo somente leitura / histórico). */
  somenteLeitura?: boolean
  onCorrigirItem?: (item: ItemRevisaoModelo) => void
  onIgnorarItem?: (item: ItemRevisaoModelo) => void
  onCorrigirTodos?: () => void
  onCorrigirSoErros?: () => void
  onManterComoEsta?: () => void
}

function IconeGravidade({ g }: { g: GravidadeRevisaoModelo }) {
  if (g === 'erro') return <ShieldAlert size={14} />
  if (g === 'atencao') return <AlertTriangle size={14} />
  return <SpellCheck size={14} />
}

export function RevisaoModeloCard({
  itens,
  semProblemas = false,
  mensagemVazia,
  loading = false,
  busy = false,
  isLight = false,
  somenteLeitura = false,
  onCorrigirItem,
  onIgnorarItem,
  onCorrigirTodos,
  onCorrigirSoErros,
  onManterComoEsta,
}: Props) {
  const corTexto = isLight ? '#1E1E1E' : '#fff'
  const corSec = isLight ? '#5E5E5E' : '#9ca3af'
  const painelBg = isLight ? '#F7F7F7' : 'rgba(0,0,0,0.28)'
  const borda = isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.08)'

  if (loading) {
    return (
      <div
        className="rounded-2xl p-4 flex items-center gap-2 text-sm"
        style={{ background: painelBg, border: borda, color: '#D4AF37' }}
      >
        <Loader2 className="animate-spin" size={16} />
        Revisando o modelo…
      </div>
    )
  }

  if (semProblemas || (!itens.length && mensagemVazia)) {
    return (
      <p className="text-sm flex items-center gap-2" style={{ color: '#22C55E' }}>
        <Check size={16} />
        {mensagemVazia || MSG_REVISAO_SEM_PROBLEMAS}
      </p>
    )
  }

  if (!itens.length) return null

  const pendentes = itens.filter((i) => i.status === 'pendente')
  const resolvidos = itens.filter((i) => i.status !== 'pendente')
  const grupos: GravidadeRevisaoModelo[] = ['erro', 'atencao', 'forma']

  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{
        background: isLight ? '#fff' : 'rgba(20,24,32,0.95)',
        border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.28)',
        boxShadow: isLight ? '0 1px 3px rgba(0,0,0,0.04)' : '0 12px 40px rgba(0,0,0,0.35)',
      }}
    >
      <div
        className="px-4 py-3 flex flex-wrap items-center justify-between gap-2"
        style={{
          borderBottom: borda,
          background: isLight ? 'rgba(212,175,55,0.08)' : 'rgba(212,175,55,0.10)',
        }}
      >
        <div>
          <h3 className="text-sm font-bold" style={{ color: corTexto }}>
            Revisão do modelo
          </h3>
          <p className="text-[11px] mt-0.5" style={{ color: corSec }}>
            {pendentes.length
              ? `${pendentes.length} pendente(s) · a IA não corrige sozinha`
              : 'Todas as decisões registradas'}
          </p>
        </div>

        {!somenteLeitura && pendentes.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={busy}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
              style={{ background: 'rgba(212,175,55,0.2)', color: '#D4AF37' }}
              onClick={onCorrigirTodos}
            >
              Corrigir todos
            </button>
            <button
              type="button"
              disabled={busy}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
              style={{ background: 'rgba(239,68,68,0.12)', color: '#f87171' }}
              onClick={onCorrigirSoErros}
            >
              Corrigir só os erros
            </button>
            <button
              type="button"
              disabled={busy}
              className="px-3 py-1.5 rounded-lg text-[11px] font-medium"
              style={{ color: corSec, border: borda }}
              onClick={onManterComoEsta}
            >
              Manter como está
            </button>
          </div>
        )}
      </div>

      <div className="p-3 space-y-4 max-h-[52vh] overflow-y-auto">
        {grupos.map((g) => {
          const lista = itens.filter((i) => i.gravidade === g)
          if (!lista.length) return null
          const c = corGravidade(g)
          return (
            <div key={g}>
              <div
                className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide mb-2 px-2 py-0.5 rounded-full"
                style={{ background: c.bg, color: c.badge, border: `1px solid ${c.border}` }}
              >
                <IconeGravidade g={g} />
                {LABEL_GRAVIDADE[g]}
                <span style={{ opacity: 0.7 }}>· {lista.length}</span>
              </div>
              <ul className="space-y-2">
                {lista.map((item) => {
                  const cores = corGravidade(item.gravidade)
                  const feito = item.status !== 'pendente'
                  return (
                    <li
                      key={item.id}
                      className="rounded-xl p-3 text-xs"
                      style={{
                        background: cores.bg,
                        border: `1px solid ${cores.border}`,
                        opacity: feito ? 0.72 : 1,
                      }}
                    >
                      {item.trecho ? (
                        <blockquote
                          className="mb-2 px-2 py-1.5 rounded-lg text-[11px] italic whitespace-pre-wrap"
                          style={{
                            background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(0,0,0,0.25)',
                            color: corTexto,
                            borderLeft: `3px solid ${cores.badge}`,
                          }}
                        >
                          {item.trecho}
                        </blockquote>
                      ) : null}
                      <p className="font-semibold" style={{ color: cores.text }}>
                        {item.problema}
                      </p>
                      {item.sugestao ? (
                        <p className="mt-1.5" style={{ color: corSec }}>
                          <span className="font-medium" style={{ color: corTexto }}>
                            Sugestão:{' '}
                          </span>
                          {item.sugestao}
                        </p>
                      ) : null}
                      {item.motivo ? (
                        <p className="mt-1 text-[10px]" style={{ color: '#888' }}>
                          Motivo: {item.motivo}
                        </p>
                      ) : null}
                      {item.aprovado_em && (
                        <p className="mt-1 text-[10px]" style={{ color: '#888' }}>
                          {item.status === 'corrigido' ? 'Corrigido' : 'Ignorado'} em{' '}
                          {new Date(item.aprovado_em).toLocaleString('pt-BR')}
                          {item.versao_aplicada ? ` · v${item.versao_aplicada}` : ''}
                        </p>
                      )}
                      {!somenteLeitura && item.status === 'pendente' && (
                        <div className="flex gap-2 mt-2">
                          <button
                            type="button"
                            disabled={busy}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold"
                            style={{ background: 'rgba(212,175,55,0.18)', color: '#D4AF37' }}
                            onClick={() => onCorrigirItem?.(item)}
                          >
                            <Check size={12} /> Corrigir
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium"
                            style={{ color: corSec }}
                            onClick={() => onIgnorarItem?.(item)}
                          >
                            <EyeOff size={12} /> Ignorar
                          </button>
                        </div>
                      )}
                      {item.status === 'corrigido' && (
                        <span className="inline-block mt-2 text-[10px] font-bold" style={{ color: '#22C55E' }}>
                          Corrigido
                        </span>
                      )}
                      {item.status === 'ignorado' && (
                        <span className="inline-block mt-2 text-[10px] font-bold" style={{ color: corSec }}>
                          Ignorado
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}

        {resolvidos.length > 0 && pendentes.length === 0 && !somenteLeitura && (
          <p className="text-[11px]" style={{ color: corSec }}>
            Decisões registradas. Você pode salvar o modelo.
          </p>
        )}
      </div>
    </div>
  )
}
