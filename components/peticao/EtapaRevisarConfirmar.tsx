'use client'

/**
 * Etapa "Revisar e confirmar" no MESMO modal do formulário.
 * Não abre segundo overlay — troca só o conteúdo.
 */

import { ArrowLeft, Pencil } from 'lucide-react'
import {
  StatusAnimado,
  ETAPAS_GERAR_PETICAO,
} from '@/components/ui/StatusAnimado'
import { CampoPosicaoFolhaRosto } from '@/components/peticao/CampoPosicaoFolhaRosto'
import type { PosicaoFolhaRosto } from '@/lib/folha-rosto/posicao'
import type { AlertaConsistencia } from '@/lib/validacao/consistenciaPeca'
import type { EventoRevisao } from '@/lib/peticao/eventos-revisao'

export type EtapaRevisarConfirmarProps = {
  isLight: boolean
  tituloAgente: string
  eventos: EventoRevisao[]
  avisosDatas: AlertaConsistencia[]
  camposCompletar: { campo: string; label: string }[]
  posicaoFolha: string | null | undefined
  onPosicaoFolha: (p: PosicaoFolhaRosto) => void
  onEditarEvento: (campo: string) => void
  onVoltarEditar: () => void
  onConfirmar: () => void
  gerando?: boolean
  erroGeracao?: string | null
  onTentarDeNovo?: () => void
  /** Auto-correções aplicadas no formulário (aviso + Desfazer todas). */
  correcoes?: { campo: string; antes: string; depois: string }[]
  onDesfazerCorrecoes?: () => void
}

export function EtapaRevisarConfirmar({
  isLight,
  tituloAgente,
  eventos,
  avisosDatas,
  camposCompletar,
  posicaoFolha,
  onPosicaoFolha,
  onEditarEvento,
  onVoltarEditar,
  onConfirmar,
  gerando = false,
  erroGeracao = null,
  onTentarDeNovo,
  correcoes = [],
  onDesfazerCorrecoes,
}: EtapaRevisarConfirmarProps) {
  const muted = isLight ? '#6B7280' : '#888'
  const texto = isLight ? '#1E1E1E' : '#eee'
  const cardBg = isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)'
  const border = isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.08)'

  if (gerando) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 px-6 py-16 min-h-[40vh]">
        <StatusAnimado ativo etapas={ETAPAS_GERAR_PETICAO} variante="bloco" />
        <p className="text-xs text-center" style={{ color: muted }}>
          Montando a petição de {tituloAgente}…
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 px-6 py-4 pb-8 max-w-2xl mx-auto w-full">
      <div>
        <h2 className="text-lg font-bold" style={{ color: '#D4AF37' }}>
          Revisar e confirmar
        </h2>
        <p className="text-xs mt-1" style={{ color: muted }}>
          Confira a linha do tempo e as opções antes de gerar. Seus dados
          permanecem neste formulário.
        </p>
      </div>

      {/* a) Linha do tempo */}
      <section>
        <h3
          className="text-[10px] font-bold tracking-widest mb-2"
          style={{ color: 'rgba(212,175,55,0.85)' }}
        >
          LINHA DO TEMPO DO CASO
        </h3>
        {eventos.length === 0 ? (
          <p className="text-xs" style={{ color: muted }}>
            Nenhum evento com data válida ainda. Volte e preencha as datas.
          </p>
        ) : (
          <ol className="space-y-2 m-0 p-0 list-none">
            {eventos.map((ev, i) => (
              <li
                key={ev.id}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5"
                style={{ background: cardBg, border }}
              >
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold flex-shrink-0"
                  style={{ background: '#0A2540', color: '#fff' }}
                >
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold" style={{ color: texto }}>
                    {ev.titulo}
                  </div>
                  <div className="text-[11px]" style={{ color: muted }}>
                    {ev.data}
                  </div>
                </div>
                <button
                  type="button"
                  className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-lg flex-shrink-0"
                  style={{
                    border: '1px solid rgba(212,175,55,0.4)',
                    color: '#D4AF37',
                  }}
                  onClick={() => onEditarEvento(ev.campo)}
                >
                  <Pencil size={12} /> Editar
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* b) Avisos de coerência (amarelo, não bloqueia) */}
      {avisosDatas.length > 0 ? (
        <section
          className="rounded-xl px-3 py-2.5 space-y-1.5"
          style={{
            background: isLight
              ? 'rgba(234,179,8,0.12)'
              : 'rgba(234,179,8,0.15)',
            border: '1px solid rgba(234,179,8,0.5)',
          }}
          role="status"
        >
          <p
            className="text-xs font-semibold m-0"
            style={{ color: isLight ? '#854D0E' : '#FDE68A' }}
          >
            Avisos de datas (não bloqueiam a geração)
          </p>
          <ul
            className="m-0 pl-4 space-y-1 text-[11px]"
            style={{ color: isLight ? '#713F12' : '#FEF3C7' }}
          >
            {avisosDatas.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  className="underline text-left"
                  onClick={() => a.campo && onEditarEvento(a.campo)}
                >
                  {a.mensagem}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {correcoes.length > 0 ? (
        <section
          className="rounded-xl px-3 py-2.5 space-y-1.5"
          style={{ background: cardBg, border }}
        >
          <p className="text-xs font-semibold m-0" style={{ color: texto }}>
            {correcoes.length} correção(ões) automática(s)
          </p>
          <ul
            className="m-0 pl-4 space-y-1 text-[11px]"
            style={{ color: muted }}
          >
            {correcoes.map((c, i) => (
              <li key={`${c.campo}-${i}`}>
                {c.campo}: “{c.antes.slice(0, 40)}
                {c.antes.length > 40 ? '…' : ''}” → “{c.depois.slice(0, 40)}
                {c.depois.length > 40 ? '…' : ''}”
              </li>
            ))}
          </ul>
          {onDesfazerCorrecoes ? (
            <button
              type="button"
              className="text-[11px] font-bold underline"
              style={{ color: '#D9A21B' }}
              onClick={onDesfazerCorrecoes}
            >
              Desfazer todas
            </button>
          ) : null}
        </section>
      ) : null}

      {/* c) Campos → [COMPLETAR] / Só o que falta */}
      {camposCompletar.length > 0 ? (
        <section
          className="rounded-xl px-3 py-2.5 space-y-1.5"
          style={{ background: cardBg, border }}
        >
          <p className="text-xs font-semibold m-0" style={{ color: texto }}>
            Campos que vão como caixas [COMPLETAR] na petição
          </p>
          <p className="text-[11px] m-0" style={{ color: muted }}>
            Vão aparecer como caixas [COMPLETAR] na petição
          </p>
          <ul
            className="m-0 pl-4 space-y-1 text-[11px]"
            style={{ color: muted }}
          >
            {camposCompletar.map((c) => (
              <li key={c.campo}>
                <button
                  type="button"
                  className="underline text-left"
                  onClick={() => onEditarEvento(c.campo)}
                >
                  {c.label}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* d) Folha de rosto */}
      <section>
        <CampoPosicaoFolhaRosto
          value={posicaoFolha}
          onChange={onPosicaoFolha}
          disabled={gerando}
        />
      </section>

      {/* Erro */}
      {erroGeracao ? (
        <div
          className="rounded-xl px-3 py-2.5 text-xs"
          style={{
            background: 'rgba(239,68,68,0.1)',
            border: '1px solid rgba(239,68,68,0.4)',
            color: isLight ? '#991B1B' : '#FCA5A5',
          }}
          role="alert"
        >
          Não foi possível gerar agora: {erroGeracao}
        </div>
      ) : null}

      {/* e) Botões 48px */}
      <div className="flex flex-col sm:flex-row gap-3 pt-1">
        <button
          type="button"
          onClick={onVoltarEditar}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold"
          style={{
            minHeight: 48,
            border,
            color: texto,
            background: 'transparent',
          }}
        >
          <ArrowLeft size={16} /> Voltar e editar
        </button>
        {erroGeracao && onTentarDeNovo ? (
          <button
            type="button"
            onClick={onTentarDeNovo}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold"
            style={{
              minHeight: 48,
              background: 'linear-gradient(135deg,#D4AF37,#F0D060)',
              color: '#000',
            }}
          >
            Tentar de novo
          </button>
        ) : (
          <button
            type="button"
            onClick={onConfirmar}
            disabled={gerando}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold disabled:opacity-60"
            style={{
              minHeight: 48,
              background: 'linear-gradient(135deg,#D4AF37,#F0D060)',
              color: '#000',
            }}
            data-testid="confirmar-e-gerar"
          >
            Confirmar e gerar
          </button>
        )}
      </div>
    </div>
  )
}
