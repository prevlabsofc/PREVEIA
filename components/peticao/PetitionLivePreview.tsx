'use client'

import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  Expand,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  ZoomIn,
  ZoomOut,
  X,
} from 'lucide-react'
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

/** Fullscreen 100dvh com zoom e Esc/X. */
function PetitionFullscreen({
  children,
  isLight,
  border,
  muted,
  onClose,
}: {
  children: ReactNode
  isLight: boolean
  border: string
  muted: string
  onClose: () => void
}) {
  const [zoom, setZoom] = useState(1)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col overflow-hidden"
      style={{
        height: '100dvh',
        background: isLight ? '#F8F8F8' : '#0A0A0A',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Prévia em tela cheia"
    >
      <div
        className="flex items-center justify-between gap-2 px-4 py-3 flex-shrink-0"
        style={{ borderBottom: `1px solid ${border}` }}
      >
        <span
          className="text-[10px] font-bold tracking-widest"
          style={{ color: '#D4AF37' }}
        >
          PRÉVIA DA PETIÇÃO
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="p-1.5 rounded-lg"
            style={{ color: muted }}
            aria-label="Diminuir zoom"
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.1).toFixed(2))))}
          >
            <ZoomOut size={16} />
          </button>
          <span className="text-[11px] w-10 text-center" style={{ color: muted }}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            className="p-1.5 rounded-lg"
            style={{ color: muted }}
            aria-label="Aumentar zoom"
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2))))}
          >
            <ZoomIn size={16} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg ml-1"
            style={{ color: muted }}
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-auto overflow-x-hidden p-4">
        <div
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'top center',
            width: '100%',
          }}
        >
          {children}
        </div>
      </div>
      <div
        className="px-4 py-2 flex justify-end flex-shrink-0"
        style={{ borderTop: `1px solid ${border}` }}
      >
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg"
          style={{ color: '#D4AF37', border: `1px solid ${border}` }}
        >
          <Minimize2 size={13} /> Reduzir
        </button>
      </div>
    </div>
  )
}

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
 * formData é aplicado com debounce ~300ms para não recalcular a cada tecla.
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
  /** Snapshot debounced (~300ms) — aceito do prompt consolidado. */
  const [formDebounced, setFormDebounced] = useState(formData)

  useEffect(() => {
    const t = window.setTimeout(() => setFormDebounced(formData), 300)
    return () => window.clearTimeout(t)
  }, [formData])

  const hasStream = Boolean(streamingText?.trim()) || streaming

  const enderecoCompleto = useMemo(() => {
    const parts = [
      formDebounced.autor_logradouro,
      formDebounced.autor_numero ? `nº ${formDebounced.autor_numero}` : '',
      formDebounced.autor_bairro,
      [formDebounced.autor_municipio, formDebounced.autor_uf]
        .filter(Boolean)
        .join('/'),
      formDebounced.autor_cep ? `CEP ${formDebounced.autor_cep}` : '',
    ].filter(Boolean)
    return parts.length ? parts.join(', ') : ''
  }, [formDebounced])

  const estadoCivil =
    formDebounced.estado_civil &&
    (LABELS_ESTADO_CIVIL[
      formDebounced.estado_civil as keyof typeof LABELS_ESTADO_CIVIL
    ] ||
      formDebounced.estado_civil)

  const subsecao = dash(formDebounced.subsecao_judiciaria)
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
    const form = formSdComPendentes(formDebounced)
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
  }, [isSeguroDefeso, hasStream, formDebounced, adv])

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
              <strong>{dash(formDebounced.nome)}</strong>
              {', '}
              {dash(estadoCivil || formDebounced.estado_civil)}
              {', '}
              {dash(
                formDebounced.profissao ||
                  formDebounced.profession ||
                  formDebounced.atividade,
              )}
              {', '}
              {flexaoGenero(
                formDebounced.sexo_parte_autora || formDebounced.nascido_a,
                'nascido',
                'nascida',
                '[PENDENTE: nascido/a]',
              )}{' '}
              em{' '}
              {fmtDataBr(
                formDebounced.data_nascimento || formDebounced.nascimento,
              )}
              {', '}
              {flexaoGenero(
                formDebounced.sexo_parte_autora || formDebounced.nascido_a,
                'portador',
                'portadora',
                'portador(a)',
              )}{' '}
              do CPF nº {dash(formDebounced.cpf)}
              {formDebounced.rg ? `, RG nº ${formDebounced.rg}` : ''}
              {', '}
              {flexaoGenero(
                formDebounced.sexo_parte_autora || formDebounced.nascido_a,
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

            {(formDebounced.nome_crianca ||
              formDebounced.nb ||
              formDebounced.motivo_inss) && (
              <div
                className="mt-3 pt-3 space-y-1"
                style={{ borderTop: `1px solid ${border}`, fontSize: 10 }}
              >
                <div>
                  <span style={{ color: muted }}>Filho(a): </span>
                  {dash(formDebounced.nome_crianca)}
                  {formDebounced.data_nascimento_crianca
                    ? ` · nasc. ${fmtDataBr(formDebounced.data_nascimento_crianca)}`
                    : ''}
                </div>
                <div>
                  <span style={{ color: muted }}>NB: </span>
                  {dash(formDebounced.nb)}
                </div>
                <div>
                  <span style={{ color: muted }}>Indeferimento: </span>
                  {fmtDataBr(formDebounced.data_indeferimento)}
                  {formDebounced.motivo_inss
                    ? ` — ${formDebounced.motivo_inss}`
                    : ''}
                </div>
                {(() => {
                  const raw = String(formDebounced.houve_recurso || '')
                    .normalize('NFD')
                    .replace(/\p{M}/gu, '')
                    .toLowerCase()
                    .trim()
                  const proto = String(
                    formDebounced.protocolo_recurso ||
                      formDebounced.numero_recurso ||
                      '',
                  ).trim()
                  const dataRec = String(
                    formDebounced.data_recurso || '',
                  ).trim()
                  const sim =
                    /^(sim|s|true|1|yes)$/.test(raw) ||
                    ((!raw || raw === 'pendente') &&
                      Boolean(proto || dataRec))
                  if (!sim) return null
                  return (
                    <div>
                      <span style={{ color: muted }}>Recurso: </span>
                      {proto || '—'}
                      {dataRec ? ` · ${fmtDataBr(dataRec)}` : ''}
                      {formDebounced.motivo_inss
                        ? ` — ${formDebounced.motivo_inss}`
                        : ''}
                    </div>
                  )
                })()}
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
        <PetitionFullscreen
          isLight={isLight}
          border={border}
          muted={muted}
          onClose={() => setExpanded(false)}
        >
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
            <div className="max-w-3xl mx-auto w-full overflow-x-hidden">{panel}</div>
          )}
        </PetitionFullscreen>
      )}
    </>
  )
}
