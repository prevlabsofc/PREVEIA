'use client'

import { useEffect, useMemo, useState } from 'react'
import { Expand, Minimize2, PanelRightClose, PanelRightOpen, X } from 'lucide-react'
import { PeticaoPreview } from '@/components/peticao/PeticaoPreview'
import type { DadosAdvogadoPeticao, EstiloPeticao } from '@/lib/peticao-export'
import '@/components/editor/folha-documento.css'
import { LABELS_ESTADO_CIVIL } from '@/lib/validar-form-peticao'
import {
  AGENT_SEGURO_DEFESO,
  dadosSeguroDefesoDoForm,
  montarConteudoSeguroDefeso,
  serializarConteudoSeguroDefeso,
} from '@/lib/seguro-defeso'
import {
  LABELS_CAMPOS_SEGURO_DEFESO,
  camposFormPendenciaSeguroDefeso,
} from '@/lib/seguro-defeso/montar-conteudo'

type Props = {
  formData: Record<string, string>
  adv?: DadosAdvogadoPeticao | null
  streamingText?: string
  streaming?: boolean
  isLight: boolean
  estilo?: EstiloPeticao
  corPeticao?: string
  agentType?: string | null
  /** Quando true, esconde o painel (pai controla layout). */
  collapsed?: boolean
  onToggleCollapse?: () => void
  className?: string
  /** Compacto para coluna estreita. */
  compact?: boolean
}

function dash(v: string | null | undefined): string {
  const t = String(v || '').trim()
  return t || '—'
}

function fmtDataBr(iso: string): string {
  const s = String(iso || '').trim()
  if (!s) return '—'
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  return s
}

/** Preenche vazios com [PENDENTE: campo] (espelha montar-conteudo + condicionais). */
function formSdComPendentes(form: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = { ...form }
  for (const k of camposFormPendenciaSeguroDefeso(form)) {
    // Select sim/não: vazio permanece vazio → montar-conteudo usa [PENDENTE: houve recurso?].
    if (k === 'houve_recurso') continue
    const label = LABELS_CAMPOS_SEGURO_DEFESO[k] || k
    const cur = String(out[k] || '').trim()
    if (!cur || /^\[PENDENTE\b/i.test(cur)) out[k] = `[PENDENTE: ${label}]`
  }
  return out
}

/** Concordância: só flexiona com gênero explícito; vazio → neutro/PENDENTE. */
function flexaoGenero(
  sexo: string | null | undefined,
  masc: string,
  fem: string,
  neutro: string,
): string {
  const s = String(sexo || '').trim().toLowerCase()
  if (s === 'masculino' || s === 'm' || s === 'nascido') return masc
  if (s === 'feminino' || s === 'f' || s === 'nascida') return fem
  return neutro
}

/**
 * Prévia da petição em tempo real (formulário + streaming).
 * Compartilhada entre IA Geral e modal de agentes.
 */
export function PetitionLivePreview({
  formData,
  adv,
  streamingText = '',
  streaming = false,
  isLight,
  estilo = 'classico',
  corPeticao = '#1a1a2e',
  agentType = null,
  collapsed = false,
  onToggleCollapse,
  className = '',
  compact = false,
}: Props) {
  const [expanded, setExpanded] = useState(false)
  const [logoSrc, setLogoSrc] = useState<string | null>(null)
  const [logoFailed, setLogoFailed] = useState(false)
  const hasStream = Boolean(streamingText?.trim()) || streaming

  const enderecoCompleto = useMemo(() => {
    const parts = [
      formData.autor_logradouro,
      formData.autor_numero ? `nº ${formData.autor_numero}` : '',
      formData.autor_bairro,
      [formData.autor_municipio, formData.autor_uf].filter(Boolean).join('/'),
      formData.autor_cep ? `CEP ${formData.autor_cep}` : '',
    ].filter(Boolean)
    return parts.length ? parts.join(', ') : ''
  }, [formData])

  const estadoCivil =
    formData.estado_civil &&
    (LABELS_ESTADO_CIVIL[formData.estado_civil as keyof typeof LABELS_ESTADO_CIVIL] ||
      formData.estado_civil)

  const subsecao = dash(formData.subsecao_judiciaria)
  const escritorioNome = adv?.office_name || adv?.name || 'Escritório'
  const oabUf = String(adv?.oab_uf || '').trim()
  const oabNum = String(adv?.oab_number || adv?.oab_sociedade || '').trim()
  const showOab = Boolean(oabUf || oabNum)
  const isSeguroDefeso = agentType === AGENT_SEGURO_DEFESO
  const muted = isLight ? '#6B6457' : '#8E8E8E'
  /* Folha de documento: sempre branco/preto (tokens fixos), independente do tema */
  const ink = 'var(--folha-texto, #000000)'
  const paper = 'var(--folha-bg, #ffffff)'
  const border = isLight ? '#EADFC4' : 'rgba(212,175,55,0.22)'

  const previewSdText = useMemo(() => {
    if (!isSeguroDefeso || hasStream) return ''
    const form = formSdComPendentes(formData)
    const dados = dadosSeguroDefesoDoForm(form, {
      nomeEscritorio: String(adv?.office_name || adv?.name || '').trim() || '[PENDENTE: escritório]',
      localEscritorio: String(adv?.cidade || adv?.estado || '').trim(),
      advogadosAssinatura: adv?.name
        ? [
            {
              nome: String(adv.name),
              oab:
                adv.oab_number || adv.oab_sociedade
                  ? `OAB/${String(adv.oab_uf || '').trim()} nº ${String(adv.oab_number || adv.oab_sociedade || '').trim()}`.trim()
                  : '',
            },
          ]
        : [],
      percentualHonorarios: null,
    })
    return serializarConteudoSeguroDefeso(montarConteudoSeguroDefeso(dados))
  }, [isSeguroDefeso, hasStream, formData, adv])

  // Mesma origem do PDF: data URL ou proxy /api/logo-data-url; se falhar, some a imagem.
  useEffect(() => {
    let cancelled = false
    setLogoFailed(false)

    async function resolveLogo() {
      const raw = String(adv?.logo_url || '').trim()
      if (!raw) {
        setLogoSrc(null)
        return
      }
      if (raw.startsWith('data:image/')) {
        setLogoSrc(raw)
        return
      }
      if (!/^https?:\/\//i.test(raw)) {
        setLogoSrc(null)
        return
      }
      try {
        const res = await fetch('/api/logo-data-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: raw }),
        })
        if (!res.ok) {
          if (!cancelled) setLogoSrc(null)
          return
        }
        const json = (await res.json().catch(() => ({}))) as { dataUrl?: string }
        if (cancelled) return
        if (json.dataUrl?.startsWith('data:image/')) setLogoSrc(json.dataUrl)
        else setLogoSrc(null)
      } catch {
        if (!cancelled) setLogoSrc(null)
      }
    }

    void resolveLogo()
    return () => {
      cancelled = true
    }
  }, [adv?.logo_url])

  const showLogo = Boolean(logoSrc) && !logoFailed

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggleCollapse}
        className="flex items-center justify-center w-9 h-9 rounded-xl flex-shrink-0"
        style={{
          background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)',
          border: `1px solid ${border}`,
          color: '#D4AF37',
        }}
        title="Mostrar prévia"
        aria-label="Mostrar prévia da petição"
      >
        <PanelRightOpen size={16} />
      </button>
    )
  }

  const panel = (
    <div
      className={`flex flex-col h-full min-h-0 ${className}`.trim()}
      style={{
        background: isLight ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.03)',
        border: `1px solid ${border}`,
        borderRadius: 16,
      }}
    >
      <div
        className="flex items-center justify-between gap-2 px-3 py-2.5 flex-shrink-0"
        style={{ borderBottom: `1px solid ${border}` }}
      >
        <span className="text-[9px] font-bold tracking-widest" style={{ color: '#D4AF37' }}>
          PRÉVIA DA PETIÇÃO
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="p-1.5 rounded-lg transition-opacity hover:opacity-80"
            style={{ color: muted }}
            title="Expandir"
            aria-label="Expandir prévia"
          >
            <Expand size={14} />
          </button>
          {onToggleCollapse ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="p-1.5 rounded-lg transition-opacity hover:opacity-80"
              style={{ color: muted }}
              title="Recolher prévia"
              aria-label="Recolher prévia"
            >
              <PanelRightClose size={14} />
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3">
        {hasStream || (isSeguroDefeso && previewSdText) ? (
          <div className={compact ? 'min-h-[200px]' : 'min-h-[280px]'}>
            <PeticaoPreview
              text={hasStream ? streamingText || ' ' : previewSdText}
              adv={adv || null}
              estilo={estilo}
              corPeticao={corPeticao}
              streaming={streaming}
              agentType={agentType}
            />
          </div>
        ) : (
          <article
            className="rounded-lg p-4 text-[11px] leading-relaxed"
            style={{
              background: paper,
              color: ink,
              fontFamily: 'Georgia, "Times New Roman", serif',
              boxShadow: isLight ? '0 1px 4px rgba(0,0,0,0.06)' : 'none',
            }}
          >
            {/* Cabeçalho / logo — nunca exibe ícone de imagem quebrada */}
            <header className="flex items-start gap-3 mb-4 pb-3" style={{ borderBottom: `1px solid ${border}` }}>
              {showLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoSrc!}
                  alt=""
                  style={{ width: 40, height: 40, objectFit: 'contain', borderRadius: 6 }}
                  onError={() => setLogoFailed(true)}
                />
              ) : (
                <div
                  aria-hidden
                  title="Logo do escritório não cadastrado"
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 6,
                    flexShrink: 0,
                    border: `1px dashed ${border}`,
                    background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)',
                  }}
                />
              )}
              <div className="min-w-0">
                <div className="font-bold text-xs truncate">{dash(escritorioNome)}</div>
                {showOab ? (
                  <div style={{ color: muted, fontSize: 10 }}>
                    OAB{oabUf ? `/${oabUf}` : ''}
                    {oabNum ? ` ${oabNum}` : ''}
                  </div>
                ) : null}
              </div>
            </header>

            {/* Endereçamento */}
            <p className="font-bold text-center uppercase mb-4 tracking-wide" style={{ fontSize: 10, lineHeight: 1.45 }}>
              Excelentíssimo(a) Senhor(a) Doutor(a) Juiz(a) Federal da Subseção Judiciária de{' '}
              <span style={{ color: subsecao === '—' ? muted : ink }}>{subsecao}</span>
            </p>

            {/* Qualificação — gênero só com campo explícito (nunca assume feminino) */}
            <p className="text-justify mb-3" style={{ fontSize: 11 }}>
              <strong>{dash(formData.nome)}</strong>
              {', '}
              {dash(estadoCivil || formData.estado_civil)}
              {', '}
              {dash(formData.profissao || formData.profession || formData.atividade)}
              {', '}
              {flexaoGenero(
                formData.sexo_parte_autora || formData.nascido_a,
                'nascido',
                'nascida',
                '[PENDENTE: nascido/a]',
              )}{' '}
              em {fmtDataBr(formData.data_nascimento || formData.nascimento)}
              {', '}
              {flexaoGenero(
                formData.sexo_parte_autora || formData.nascido_a,
                'portador',
                'portadora',
                'portador(a)',
              )}{' '}
              do CPF nº {dash(formData.cpf)}
              {formData.rg ? `, RG nº ${formData.rg}` : ''}
              {', '}
              {flexaoGenero(
                formData.sexo_parte_autora || formData.nascido_a,
                'residente e domiciliado',
                'residente e domiciliada',
                'residente e domiciliado(a)',
              )}{' '}
              em {dash(enderecoCompleto)}
              {', vem, por seus procuradores, propor a presente ação.'}
            </p>

            <p className="mb-2" style={{ color: muted, fontSize: 10 }}>
              Em face do INSTITUTO NACIONAL DO SEGURO SOCIAL — INSS.
            </p>

            {(formData.nome_crianca || formData.nb || formData.motivo_inss) && (
              <div className="mt-3 pt-3 space-y-1" style={{ borderTop: `1px solid ${border}`, fontSize: 10 }}>
                <div>
                  <span style={{ color: muted }}>Filho(a): </span>
                  {dash(formData.nome_crianca)}
                  {formData.data_nascimento_crianca
                    ? ` · nasc. ${fmtDataBr(formData.data_nascimento_crianca)}`
                    : ''}
                </div>
                <div>
                  <span style={{ color: muted }}>NB: </span>
                  {dash(formData.nb)}
                </div>
                <div>
                  <span style={{ color: muted }}>Indeferimento: </span>
                  {fmtDataBr(formData.data_indeferimento)}
                  {formData.motivo_inss ? ` — ${formData.motivo_inss}` : ''}
                </div>
              </div>
            )}
          </article>
        )}
      </div>
    </div>
  )

  return (
    <>
      {panel}
      {expanded && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.78)', backdropFilter: 'blur(6px)' }}
          onClick={() => setExpanded(false)}
        >
          <div
            className="w-full max-w-4xl h-[90vh] flex flex-col rounded-2xl overflow-hidden"
            style={{
              background: isLight ? '#F8F8F8' : '#0A0A0A',
              border: `1px solid ${border}`,
            }}
            onClick={e => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between px-4 py-3 flex-shrink-0"
              style={{ borderBottom: `1px solid ${border}` }}
            >
              <span className="text-[10px] font-bold tracking-widest" style={{ color: '#D4AF37' }}>
                PRÉVIA DA PETIÇÃO
              </span>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="p-1.5 rounded-lg"
                style={{ color: muted }}
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-4">
              {hasStream || (isSeguroDefeso && previewSdText) ? (
                <PeticaoPreview
                  text={hasStream ? streamingText || ' ' : previewSdText}
                  adv={adv || null}
                  estilo={estilo}
                  corPeticao={corPeticao}
                  streaming={streaming}
                  agentType={agentType}
                />
              ) : (
                <div className="max-w-2xl mx-auto">{panel}</div>
              )}
            </div>
            <div className="px-4 py-2 flex justify-end flex-shrink-0" style={{ borderTop: `1px solid ${border}` }}>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg"
                style={{ color: '#D4AF37', border: `1px solid ${border}` }}
              >
                <Minimize2 size={13} /> Reduzir
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
