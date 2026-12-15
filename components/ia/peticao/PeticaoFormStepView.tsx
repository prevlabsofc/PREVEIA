'use client'

import { useMemo, useCallback, type CSSProperties, type Dispatch, type SetStateAction } from 'react'
import {
  GRUPOS_AGENTES,
  type AgenteCatalogItem,
  type GrupoAgentesDef,
} from '@/lib/agentes/catalogo'
import { ICONE_GRUPO_MAP, iconeDoAgente } from '@/lib/agentes/icones-catalogo'
import {
  labelDaSecao,
  secoesDoAgente,
  type PeticaoChatStepId,
  type PeticaoFormStepData,
} from '@/lib/agentes/peticao-chat-fluxo'
import {
  BarraModeloPreenchimento,
  type BarraModeloPreenchimentoProps,
} from '@/components/modelos-preenchimento/BarraModeloPreenchimento'
import type { EstadoFormularioModelo } from '@/lib/modelos-preenchimento/extrair'
import { CampoTextoLongo, type EstadoSugestaoUi } from '@/components/ui/CampoTextoLongo'
import {
  patchRestaurarSugestao,
  sugestaoEfetivaCampo,
} from '@/lib/modelos-preenchimento/sugestao-campo'
import {
  ESTADOS_CIVIS_SM,
  LABELS_ESTADO_CIVIL,
  mascaraCPF,
  type ErrosFormSm,
} from '@/lib/validar-form-peticao'
import { ESTADOS_BRASIL } from '@/lib/estados-brasil'
import { mascaraCEP } from '@/lib/formatar-endereco'
import {
  buscarSubsecao,
  formatarSubsecaoUf,
  listarSubsecoesUf,
} from '@/lib/jurisdicao/subsecoes'
import { CamposJurisdicaoOab } from '@/components/peticao/CamposJurisdicaoOab'
import { CampoPosicaoFolhaRosto } from '@/components/peticao/CampoPosicaoFolhaRosto'
import { CHAVE_FORM_POSICAO_FOLHA } from '@/lib/folha-rosto/posicao'
import { ClienteCombobox } from '@/components/clientes/ClienteCombobox'
import type { LawyerOab } from '@/lib/lawyer-oabs'
import { SeletorAtividadeSeguradoEspecial } from '@/components/agentes/SeletorAtividadeSeguradoEspecial'
import {
  lerAtividadeSeguradoEspecial,
  patchFormPorAtividade,
  provasOpcoesPorAtividade,
  type AtividadeSeguradoEspecial,
} from '@/lib/agentes/atividade-segurado-especial'
import type { EstiloPeticao } from '@/lib/peticao-export'
import { DocumentoChatCard } from '@/components/ia/DocumentoChatCard'
import {
  StatusAnimado,
  ETAPAS_GERAR_PETICAO,
} from '@/components/ui/StatusAnimado'
import { PeticaoChatCard, PeticaoContinuarBtn } from './PeticaoChatCard'
import {
  FormSection,
  FormField,
  ProvasChecklist,
  EstiloFormatacao,
} from '@/components/ia/peticao/form'
import { toDateInputValue } from '@/lib/to-date-input'
import { alertasConsistenciaPeca } from '@/lib/validacao/consistenciaPeca'
import { AlertasConsistenciaPeca } from '@/components/peticao/AlertasConsistenciaPeca'
import {
  CAMPO_AFASTAMENTO_GESTACAO,
  CAMPO_FORMA_TRABALHO,
  CAMPO_HISTORICO_FATOS,
  CAMPO_INSTRUCOES_PETICAO,
  CAMPO_MOTIVO_INDEFERIMENTO,
  CAMPO_OBSERVACOES_CLIENTE,
  CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL,
  LABEL_AFASTAMENTO_GESTACAO,
  LABEL_TRABALHO_FORA_ATIVIDADE_RURAL,
  PLACEHOLDER_AFASTAMENTO_GESTACAO,
  PLACEHOLDER_TRABALHO_FORA_ATIVIDADE_RURAL,
  chaveEstadoSugestao,
  lerAfastamentoGestacao,
  lerEstadoSugestao,
  lerTrabalhoForaAtividadeRural,
  sugestaoCampoSm,
} from '@/lib/agentes/sm-rural-campos'

export type ModeloPreenchimentoBridge = {
  estado: EstadoFormularioModelo
  onAplicar: BarraModeloPreenchimentoProps['onAplicar']
}

function passoComBarraModelo(step: PeticaoChatStepId, agentKey?: string): boolean {
  if (!agentKey) return false
  return !['categoria', 'agente', 'gerando', 'resultado'].includes(step)
}

type ClienteOpt = { id: string; name: string; cpf?: string | null }

export type PeticaoFormStepHandlers = {
  onEscolherCategoria: (grupo: GrupoAgentesDef) => void
  onEscolherAgente: (agente: AgenteCatalogItem, grupo: GrupoAgentesDef) => void
  onContinuarSecao: (patch?: Partial<PeticaoFormStepData>) => void
  onEditarSecao: (step: PeticaoFormStepData['step']) => void
  onGerar: (opts?: { usarMemoria?: boolean }) => void
  /** Abre o modelo pessoal sugerido (Meus modelos) em vez do fluxo padrão. */
  onUsarModeloProprio?: (modeloId: string) => void
  onCancelarFluxo: () => void
  onChangeForm: (patch: Record<string, string>) => void
  onSelecionarCliente: (clienteId: string) => void
  onToggleProva: (texto: string) => void
  onSetProvas: Dispatch<SetStateAction<string[]>>
  onContexto: (v: string) => void
  onObservacoes: (v: string) => void
  onCor: (v: string) => void
  onEstilo: (v: EstiloPeticao) => void
  onImagens: (files: FileList | File[]) => void
  onRemoverImagem: (i: number) => void
  atualizarEndereco: (patch: Record<string, string>) => void
  setSubsecaoManual: (v: boolean) => void
  /** Abre a etapa do campo pendente a partir do resumo/validação. */
  onPreencherCampo?: (step: PeticaoFormStepData['step'], fieldKey?: string) => void
  /** Lista de avisos de campos obrigatórios no resumo. */
  avisosResumo?: { campo: string; label: string; step: PeticaoFormStepData['step'] }[]
  /** Chip Avaliar após gerar a peça (só sob demanda). */
  onAvaliarPecaGerada?: (opts: {
    documentId?: string | null
    textoPeticao?: string | null
    agentKey?: string | null
  }) => void
}

export function PeticaoFormStepView({
  data,
  isLight,
  clientes,
  formErrors,
  imagensPreview,
  cepLoading,
  cepErro = null,
  subsecaoManual,
  streaming,
  handlers,
  liveForm,
  liveProvas,
  liveContexto,
  liveObs,
  liveCor,
  liveEstilo,
  liveClientId,
  oabs = [],
  modeloPreenchimento = null,
}: {
  data: PeticaoFormStepData
  isLight: boolean
  clientes: ClienteOpt[]
  formErrors: ErrosFormSm
  imagensPreview: string[]
  cepLoading: boolean
  cepErro?: string | null
  subsecaoManual: boolean
  streaming?: boolean
  handlers: PeticaoFormStepHandlers
  liveForm: Record<string, string>
  liveProvas: string[]
  liveContexto: string
  liveObs: string
  liveCor: string
  liveEstilo: EstiloPeticao
  liveClientId: string
  oabs?: LawyerOab[]
  modeloPreenchimento?: ModeloPreenchimentoBridge | null
}) {
  const barraModelo =
    passoComBarraModelo(data.step, data.agentKey) && modeloPreenchimento && data.agentKey ? (
      <BarraModeloPreenchimento
        tipoPeca={data.agentKey}
        isLight={isLight}
        estado={modeloPreenchimento.estado}
        onAplicar={modeloPreenchimento.onAplicar}
      />
    ) : null

  const done = data.status === 'done'
  const optStyle = isLight
    ? { background: '#FFFFFF', color: '#1E1E1E' }
    : { background: '#222117', color: '#F5F3EA' }
  const title = labelDaSecao(data.step, data.agentKey)

  if (data.step === 'categoria') {
    return (
      <PeticaoChatCard isLight={isLight} title="Escolha a categoria" subtitle="Categorias de petição" done={done}>
        {done ? (
          <span>{data.grupoLabel}</span>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {GRUPOS_AGENTES.map((g, idx) => {
              const Icon = ICONE_GRUPO_MAP[g.icon]
              const highlight = idx === 0
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    void handlers.onEscolherCategoria(g)
                  }}
                  className="flex items-center gap-2 h-11 px-2.5 rounded-xl text-left transition-colors min-w-0"
                  style={{
                    background: highlight
                      ? 'rgba(212,175,55,0.12)'
                      : isLight
                        ? 'rgba(0,0,0,0.03)'
                        : 'rgba(255,255,255,0.03)',
                    border: highlight
                      ? '1px solid rgba(212,175,55,0.4)'
                      : isLight
                        ? '1px solid rgba(0,0,0,0.08)'
                        : '1px solid rgba(255,255,255,0.1)',
                  }}
                >
                  <Icon size={16} color={g.color} className="flex-shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span
                      className="block text-xs font-semibold truncate"
                      style={{ color: isLight ? '#1E1E1E' : '#eee' }}
                    >
                      {g.label}
                    </span>
                    <span className="block text-[10px] truncate" style={{ color: '#888' }}>
                      {g.agentes.length} modelos
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </PeticaoChatCard>
    )
  }

  if (data.step === 'agente') {
    const grupo = GRUPOS_AGENTES.find(g => g.id === data.grupoId)
    return (
      <PeticaoChatCard isLight={isLight} title="Escolha o modelo" subtitle="Modelos desta categoria" done={done}>
        {done ? (
          <span>{data.agentNome}</span>
        ) : (
          <div className="space-y-1.5">
            {(grupo?.agentes || []).map(agente => {
              const Icon = iconeDoAgente(agente.key, agente.nome)
              return (
                <button
                  key={agente.key}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    if (grupo) void handlers.onEscolherAgente(agente, grupo)
                  }}
                  className="w-full flex items-center gap-2 h-11 px-2.5 rounded-xl text-left transition-colors hover:bg-[rgba(212,175,55,0.08)] min-w-0"
                  style={{
                    border: isLight ? '1px solid rgba(0,0,0,0.08)' : '1px solid rgba(255,255,255,0.1)',
                    background: isLight ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.02)',
                  }}
                >
                  <Icon size={16} color={grupo?.color || '#D4AF37'} className="flex-shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold truncate" style={{ color: isLight ? '#1E1E1E' : '#eee' }}>
                      {agente.nome}
                    </span>
                    <span className="block text-[10px] truncate" style={{ color: '#888' }}>
                      {agente.desc}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </PeticaoChatCard>
    )
  }

  if (data.step === 'resultado') {
    const textoLimpo = (data.resultText || '')
      .replace(/\n\[DOCUMENT_ID\]\s*[^\n]+/g, '')
      .replace(/<<<\s*META\s*>>>[\s\S]*?<<<\s*END_META\s*>>>/gi, '')
      .replace(/<<<\s*SM_RURAL_V2\s*>>>/gi, '')
      .replace(/^\s*tipo_acao\s*:\s*.+$/gim, '')
      .replace(/^\s*juizo_digital\s*:\s*.+$/gim, '')
      .replace(/<<<[^>]*>>>/g, '')
      .trim()
    const nomeCliente = liveForm.nome || null
    return (
      <DocumentoChatCard
        documentId={data.documentId}
        title="Petição gerada"
        text={textoLimpo || null}
        agentType={data.agentKey}
        clientName={nomeCliente}
        clientId={liveClientId || null}
        fileName={`peticao-${(liveForm.nome || 'cliente').replace(/\s+/g, '-').toLowerCase()}`}
        isLight={isLight}
        streaming={streaming}
        provisional={!data.documentId}
        error={data.error || null}
        revisaoStatus={data.documentId ? 'em_revisao' : null}
        onAvaliar={
          handlers.onAvaliarPecaGerada && !streaming && textoLimpo
            ? () =>
                handlers.onAvaliarPecaGerada?.({
                  documentId: data.documentId,
                  textoPeticao: textoLimpo,
                  agentKey: data.agentKey,
                })
            : undefined
        }
      />
    )
  }

  if (data.step === 'gerando') {
    return (
      <PeticaoChatCard isLight={isLight} title="Gerando petição">
        <StatusAnimado ativo etapas={ETAPAS_GERAR_PETICAO} variante="bloco" />
        <p className="text-[11px] mt-2 text-center" style={{ color: '#888' }}>
          Pressione ESC para cancelar.
        </p>
      </PeticaoChatCard>
    )
  }

  if (data.step === 'resumo') {
    const secoesAgente = secoesDoAgente(data.agentKey)
    const valorDaSecao = (id: string): string => {
      if (id === 'cliente') return liveForm.nome || '—'
      if (id === 'mae') return `${liveForm.cpf || '—'} · ${liveForm.data_nascimento || '—'}`
      if (id === 'endereco') return liveForm.endereco || liveForm.autor_municipio || '—'
      if (id === 'atividade_rural') return liveForm.periodo_segurado || '—'
      if (id === 'filho') return liveForm.nome_crianca || '—'
      if (id === 'processo' || id === 'dados_gerais') {
        return [liveForm.nb, liveForm.motivo_inss, liveForm.data_indeferimento]
          .filter(Boolean)
          .join(' · ') || '—'
      }
      if (id === 'provas') return `${liveProvas.length} marcada(s)`
      if (id === 'complementos') return liveContexto ? 'Preenchido' : '—'
      if (id === 'personalizacao') return `${liveEstilo} · ${liveCor}`
      return '—'
    }
    const secoesResumo = secoesAgente
      .filter(s => s.id !== 'resumo')
      .map(s => ({ id: s.id, label: s.label, valor: valorDaSecao(s.id) }))
    const avisos = handlers.avisosResumo || []
    const alertasConsistencia = alertasConsistenciaPeca(liveForm)
    return (
      <div className="peticao-form w-full">
        {barraModelo}
        <FormSection title="Resumo — conferir antes de gerar">
          {done ? (
            <span className="text-xs" style={{ color: '#888' }}>
              {data.enviada ? 'Petição enviada para geração' : 'Conferido'}
            </span>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px]" style={{ color: '#888' }}>
                Agente: <strong style={{ color: '#D4AF37' }}>{data.agentNome}</strong>
              </p>
              {avisos.length > 0 && (
                <div
                  className="rounded-xl p-3 space-y-2"
                  style={{
                    background: 'rgba(239,68,68,0.08)',
                    border: '1px solid rgba(239,68,68,0.35)',
                  }}
                >
                  {avisos.map(a => (
                    <div key={a.campo} className="flex items-center justify-between gap-2">
                      <span className="text-xs" style={{ color: isLight ? '#991B1B' : '#FCA5A5' }}>
                        Preencha: {a.label}
                      </span>
                      <button
                        type="button"
                        className="text-[10px] font-bold px-2.5 py-1 rounded-lg flex-shrink-0"
                        style={{
                          background: 'var(--form-btn-primary-bg, #D9A21B)',
                          color: 'var(--form-btn-primary-text, #18213A)',
                        }}
                        onClick={() => handlers.onPreencherCampo?.(a.step, a.campo)}
                      >
                        Preencher agora
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {secoesResumo.map(s => (
                <div
                  key={s.id}
                  className="flex items-start justify-between gap-2 py-1.5"
                  style={{ borderBottom: `1px solid ${isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)'}` }}
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold" style={{ color: '#D4AF37' }}>{s.label}</div>
                    <div className="text-xs truncate" style={{ color: isLight ? '#333' : '#ccc' }}>{s.valor}</div>
                  </div>
                  <button
                    type="button"
                    className="text-[10px] font-bold flex-shrink-0"
                    style={{ color: '#D4AF37' }}
                    onClick={() => handlers.onEditarSecao(s.id)}
                  >
                    Editar
                  </button>
                </div>
              ))}
              {(data.memoriaAviso || data.modeloProprioSugestao) && (
                <div
                  className="rounded-xl p-3 space-y-2"
                  style={{
                    background: 'rgba(212,175,55,0.08)',
                    border: '1px solid rgba(212,175,55,0.3)',
                  }}
                >
                  {data.memoriaAviso && (
                    <p className="text-[11px]" style={{ color: isLight ? '#5E5E5E' : '#bbb' }}>
                      {data.memoriaAviso}
                    </p>
                  )}
                  {data.modeloProprioSugestao && (
                    <div className="space-y-1.5">
                      <p className="text-[11px]" style={{ color: isLight ? '#333' : '#ddd' }}>
                        Você tem um modelo próprio para isso. Usar ele?
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          className="text-[10px] font-bold px-2.5 py-1 rounded-lg"
                          style={{ background: '#D4AF37', color: '#18213A' }}
                          onClick={() =>
                            handlers.onUsarModeloProprio?.(data.modeloProprioSugestao!.id)
                          }
                        >
                          Usar meu modelo
                        </button>
                        <button
                          type="button"
                          className="text-[10px] font-bold px-2.5 py-1 rounded-lg"
                          style={{
                            background: isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)',
                            color: isLight ? '#333' : '#ccc',
                          }}
                          onClick={() => handlers.onGerar({ usarMemoria: true })}
                        >
                          Usar o padrão do Marple
                        </button>
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    className="text-[10px] underline"
                    style={{ color: '#888' }}
                    onClick={() => handlers.onGerar({ usarMemoria: false })}
                  >
                    Gerar sem minha memória
                  </button>
                </div>
              )}
              <AlertasConsistenciaPeca
                alertas={alertasConsistencia}
                isLight={isLight}
                gerando={streaming}
                onGerarMesmoAssim={() =>
                  handlers.onGerar({ usarMemoria: data.usarMemoria !== false })
                }
              />
              <PeticaoContinuarBtn
                onClick={() => handlers.onGerar({ usarMemoria: data.usarMemoria !== false })}
                label="Gerar petição"
              />
            </div>
          )}
        </FormSection>
      </div>
    )
  }

  // Seções de formulário
  const summaryDone = (() => {
    if (data.step === 'cliente') return liveForm.nome || 'Cliente'
    if (data.step === 'mae') return liveForm.nome
    if (data.step === 'endereco') return liveForm.autor_municipio
    if (data.step === 'filho') return liveForm.nome_crianca
    if (data.step === 'provas') return `${liveProvas.length} prova(s)`
    return 'Concluído'
  })()

  return (
    <div className="peticao-form w-full">
      {barraModelo}
      {done ? (
        <PeticaoChatCard isLight={isLight} title={title} done>
          <span>{summaryDone}</span>
        </PeticaoChatCard>
      ) : (
        <FormSection title={title}>
          <SecaoCampos
            step={data.step}
            isLight={isLight}
            optStyle={optStyle}
            form={liveForm}
            errors={formErrors}
            clientes={clientes}
            selectedClientId={liveClientId}
            provas={liveProvas}
            contexto={liveContexto}
            observacoes={liveObs}
            cor={liveCor}
            estilo={liveEstilo}
            imagensPreview={imagensPreview}
            cepLoading={cepLoading}
            cepErro={cepErro}
            subsecaoManual={subsecaoManual}
            prefill={data.prefillFromText}
            handlers={handlers}
            oabs={oabs}
          />
          <div className="mt-4">
            <PeticaoContinuarBtn onClick={() => handlers.onContinuarSecao()} />
          </div>
        </FormSection>
      )}
    </div>
  )
}

function SecaoCampos({
  step,
  isLight,
  optStyle,
  form,
  errors,
  clientes: _clientes,
  selectedClientId,
  provas,
  contexto,
  observacoes,
  cor,
  estilo,
  imagensPreview,
  cepLoading,
  cepErro = null,
  subsecaoManual,
  prefill,
  handlers,
  oabs = [],
}: {
  step: PeticaoFormStepData['step']
  isLight: boolean
  optStyle: CSSProperties
  form: Record<string, string>
  errors: ErrosFormSm
  clientes: ClienteOpt[]
  selectedClientId: string
  provas: string[]
  contexto: string
  observacoes: string
  cor: string
  estilo: EstiloPeticao
  imagensPreview: string[]
  cepLoading: boolean
  cepErro?: string | null
  subsecaoManual: boolean
  prefill?: Record<string, string>
  handlers: PeticaoFormStepHandlers
  oabs?: LawyerOab[]
}) {
  const set = handlers.onChangeForm

  const propsSugestao = useCallback(
    (campo: string) => {
      const fallback = sugestaoCampoSm(campo)
      const sug = sugestaoEfetivaCampo(form, campo, fallback)
      return {
        sugestao: sug || undefined,
        estadoSugestao: lerEstadoSugestao(form, campo),
        onSugestaoEstadoChange: (est: EstadoSugestaoUi) =>
          set({ [chaveEstadoSugestao(campo)]: est }),
        onRestaurarSugestao: () => {
          const t = sugestaoEfetivaCampo(form, campo, fallback)
          if (campo === CAMPO_HISTORICO_FATOS || campo === 'contexto') {
            handlers.onContexto(t)
            set(patchRestaurarSugestao(form, 'contexto', t))
          } else if (
            campo === CAMPO_OBSERVACOES_CLIENTE ||
            campo === 'observacoes_cliente'
          ) {
            handlers.onObservacoes(t)
            set(patchRestaurarSugestao(form, 'observacoes_cliente', t))
          } else {
            set(patchRestaurarSugestao(form, campo, t))
          }
        },
      }
    },
    [form, handlers, set],
  )

  const prefillNote = useMemo(() => {
    if (!prefill || !Object.keys(prefill).length) return null
    return Object.entries(prefill)
      .map(([k, v]) => `${k}: ${v}`)
      .join(' · ')
  }, [prefill])

  const handleImagemUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files?.length) handlers.onImagens(e.target.files)
    },
    [handlers],
  )

  const limparOutrasProvas = useCallback(() => {
    set({ outras_provas: '' })
  }, [set])

  void _clientes

  return (
    <div className="peticao-form space-y-3" style={{ background: 'transparent', gap: 12 }}>
      {prefillNote ? (
        <p
          className="text-[10px] rounded-lg px-2.5 py-2"
          style={{ background: 'rgba(212,175,55,0.1)', color: '#D4AF37', border: '1px solid rgba(212,175,55,0.25)' }}
        >
          Dados detectados no texto — confira: {prefillNote}
        </p>
      ) : null}

      {(step === 'cliente' || step === 'mae' || step === 'dados_gerais') && (
        <>
          <FormField label="Cliente cadastrado">
            <ClienteCombobox
              className="input-glass w-full"
              value={selectedClientId}
              onChange={(id) => handlers.onSelecionarCliente(id)}
              allowNone
              noneLabel="Sem cadastro — nome manual"
              allowCreate
            />
          </FormField>
          <div className="peticao-form-grid-2">
            <FormField label="Nome completo" required error={errors.nome} fieldKey="nome">
              <input
                className="input-glass w-full"
                value={form.nome || ''}
                onChange={e => set({ nome: e.target.value })}
                placeholder="Maria da Silva"
                style={errors.nome ? { borderColor: '#ef4444' } : undefined}
              />
            </FormField>
            <FormField label="CPF" required error={errors.cpf} fieldKey="cpf">
              <input
                className="input-glass w-full"
                value={form.cpf || ''}
                onChange={e => set({ cpf: mascaraCPF(e.target.value) })}
                placeholder="000.000.000-00"
                style={errors.cpf ? { borderColor: '#ef4444' } : undefined}
              />
            </FormField>
          </div>
        </>
      )}

      {step === 'mae' && (
        <>
          <div className="peticao-form-grid-2">
            <FormField label="RG">
              <input className="input-glass w-full" value={form.rg || ''} onChange={e => set({ rg: e.target.value })} />
            </FormField>
            <FormField label="Data de nascimento" required error={errors.data_nascimento} fieldKey="data_nascimento">
              <input
                type="date"
                className="input-glass w-full"
                value={toDateInputValue(form.data_nascimento)}
                onChange={e => set({ data_nascimento: e.target.value })}
                style={errors.data_nascimento ? { borderColor: '#ef4444' } : undefined}
              />
            </FormField>
          </div>
          <div className="peticao-form-grid-2">
            <FormField label="Estado civil" required error={errors.estado_civil}>
              <select
                className="input-glass w-full"
                value={form.estado_civil || ''}
                onChange={e => set({ estado_civil: e.target.value })}
              >
                <option value="" style={optStyle}>Selecione</option>
                {ESTADOS_CIVIS_SM.map(k => (
                  <option key={k} value={k} style={optStyle}>{LABELS_ESTADO_CIVIL[k]}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Sexo" required error={errors.sexo_parte_autora}>
              <select
                className="input-glass w-full"
                value={form.sexo_parte_autora || ''}
                onChange={e => set({ sexo_parte_autora: e.target.value })}
              >
                <option value="" style={optStyle}>Selecione</option>
                <option value="feminino" style={optStyle}>Feminino</option>
                <option value="masculino" style={optStyle}>Masculino</option>
              </select>
            </FormField>
          </div>
          <SeletorAtividadeSeguradoEspecial
            value={lerAtividadeSeguradoEspecial(form)}
            onChange={(atividade: AtividadeSeguradoEspecial) => {
              set(
                patchFormPorAtividade(
                  form,
                  atividade,
                  form.sexo_parte_autora,
                ),
              )
            }}
            error={
              !lerAtividadeSeguradoEspecial(form) && errors.profissao
                ? 'Informe a atividade'
                : undefined
            }
            isLight={isLight}
            comSecao={false}
          />
          <FormField
            label="Profissão / atividade"
            required
            error={errors.profissao}
            help="Preenchida pela atividade — editável."
          >
            <input
              className="input-glass w-full"
              value={form.profession || form.profissao || form.atividade || ''}
              onChange={e => {
                const label = e.target.value
                set({
                  profession: label,
                  profissao: label,
                  atividade: label,
                })
              }}
              style={errors.profissao ? { borderColor: '#ef4444' } : undefined}
            />
          </FormField>
        </>
      )}

      {step === 'endereco' && (
        <>
          <div className="peticao-form-grid-2">
            <FormField
              label="CEP"
              help={cepLoading ? 'Buscando CEP…' : cepErro || undefined}
            >
              <input
                className="input-glass w-full"
                value={form.autor_cep || ''}
                onChange={e => {
                  const v = mascaraCEP(e.target.value)
                  set({ autor_cep: v })
                }}
                aria-busy={cepLoading}
              />
            </FormField>
            <FormField label="Número">
              <input
                className="input-glass w-full"
                value={form.autor_numero || ''}
                onChange={e => handlers.atualizarEndereco({ autor_numero: e.target.value })}
              />
            </FormField>
          </div>
          <FormField label="Logradouro" required error={errors.autor_logradouro}>
            <input
              className="input-glass w-full"
              value={form.autor_logradouro || ''}
              onChange={e => handlers.atualizarEndereco({ autor_logradouro: e.target.value })}
              style={errors.autor_logradouro ? { borderColor: '#ef4444' } : undefined}
            />
          </FormField>
          <div className="peticao-form-grid-2">
            <FormField label="Bairro / povoado">
              <input
                className="input-glass w-full"
                value={form.autor_bairro || ''}
                onChange={e => handlers.atualizarEndereco({ autor_bairro: e.target.value })}
              />
            </FormField>
            <FormField label="Zona">
              <select
                className="input-glass w-full"
                value={form.autor_zona || 'rural'}
                onChange={e => handlers.atualizarEndereco({ autor_zona: e.target.value })}
              >
                <option value="rural" style={optStyle}>Rural</option>
                <option value="urbana" style={optStyle}>Urbana</option>
              </select>
            </FormField>
          </div>
          <div className="peticao-form-grid-2">
            <FormField label="Município" required error={errors.autor_municipio}>
              <input
                className="input-glass w-full"
                value={form.autor_municipio || ''}
                onChange={e => handlers.atualizarEndereco({ autor_municipio: e.target.value })}
                style={errors.autor_municipio ? { borderColor: '#ef4444' } : undefined}
              />
            </FormField>
            <FormField label="UF" required error={errors.autor_uf}>
              <select
                className="input-glass w-full"
                value={form.autor_uf || ''}
                onChange={e => handlers.atualizarEndereco({ autor_uf: e.target.value })}
              >
                <option value="" style={optStyle}>Selecione</option>
                {ESTADOS_BRASIL.map(e => (
                  <option key={e.sigla} value={e.sigla} style={optStyle}>{e.sigla}</option>
                ))}
              </select>
            </FormField>
          </div>
          <CamposJurisdicaoOab
            form={form}
            onChange={(patch) => set(patch)}
            oabs={oabs}
            ufCliente={form.autor_uf}
            subsecaoSemMapeamento={
              Boolean(form.autor_municipio && form.autor_uf) &&
              !buscarSubsecao(
                form.autor_municipio || '',
                form.autor_uf || '',
              )
            }
            optionStyle={optStyle}
            className="mb-2 space-y-3"
          />
          <FormField label="Subseção judiciária" required error={errors.subsecao_judiciaria}>
            <select
              className="input-glass w-full mb-2"
              value={
                subsecaoManual
                  ? '__manual__'
                  : form.subsecao_judiciaria &&
                      listarSubsecoesUf(form.autor_uf || '').includes(
                        formatarSubsecaoUf(form.subsecao_judiciaria, form.autor_uf || ''),
                      )
                    ? formatarSubsecaoUf(form.subsecao_judiciaria, form.autor_uf || '')
                    : form.subsecao_judiciaria
                      ? '__manual__'
                      : ''
              }
              onChange={e => {
                const v = e.target.value
                if (v === '__manual__') {
                  handlers.setSubsecaoManual(true)
                  return
                }
                handlers.setSubsecaoManual(false)
                handlers.atualizarEndereco({ subsecao_judiciaria: v })
              }}
            >
              <option value="" style={optStyle}>Selecione</option>
              {listarSubsecoesUf(form.autor_uf || '').map(s => (
                <option key={s} value={s} style={optStyle}>{s}</option>
              ))}
              <option value="__manual__" style={optStyle}>Outra (digitar)</option>
            </select>
            {(subsecaoManual ||
              !buscarSubsecao(
                form.autor_municipio || '',
                form.autor_uf || '',
              )) && (
              <input
                className="input-glass w-full"
                value={form.subsecao_judiciaria || ''}
                onChange={e => {
                  handlers.setSubsecaoManual(true)
                  set({ subsecao_judiciaria: e.target.value })
                }}
                placeholder="Ex.: Bacabal/MA"
              />
            )}
          </FormField>
        </>
      )}

      {step === 'atividade_rural' && (
        <div className="secao-atividade-rural-stack">
          <FormField label="Período de atividade rural" required error={errors.periodo_segurado} fieldKey="periodo_segurado">
            <input
              className="input-glass w-full"
              value={form.periodo_segurado || ''}
              onChange={e => set({ periodo_segurado: e.target.value })}
              placeholder="[ano de início] até atualmente"
              style={errors.periodo_segurado ? { borderColor: '#ef4444' } : undefined}
            />
          </FormField>
          <FormField
            label={LABEL_AFASTAMENTO_GESTACAO}
            required
            error={errors.afastamento_gestacao}
            fieldKey={CAMPO_AFASTAMENTO_GESTACAO}
          >
            <CampoTextoLongo
              className="input-glass w-full"
              value={lerAfastamentoGestacao(form)}
              onChange={e => set({ [CAMPO_AFASTAMENTO_GESTACAO]: e.target.value })}
              placeholder={PLACEHOLDER_AFASTAMENTO_GESTACAO}
              style={errors.afastamento_gestacao ? { borderColor: '#ef4444' } : undefined}
              {...propsSugestao(CAMPO_AFASTAMENTO_GESTACAO)}
            />
          </FormField>
          <FormField label="Forma de trabalho" fieldKey={CAMPO_FORMA_TRABALHO}>
            <CampoTextoLongo
              className="input-glass w-full"
              value={form.forma_exercicio || ''}
              onChange={e => set({ forma_exercicio: e.target.value })}
              placeholder="Regime de economia familiar"
              {...propsSugestao(CAMPO_FORMA_TRABALHO)}
            />
          </FormField>
          <FormField
            label={LABEL_TRABALHO_FORA_ATIVIDADE_RURAL}
            required
            error={errors.trabalho_fora_atividade_rural}
            fieldKey={CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL}
          >
            <CampoTextoLongo
              className="input-glass w-full"
              value={lerTrabalhoForaAtividadeRural(form)}
              onChange={e =>
                set({ [CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL]: e.target.value })
              }
              placeholder={PLACEHOLDER_TRABALHO_FORA_ATIVIDADE_RURAL}
              style={
                errors.trabalho_fora_atividade_rural
                  ? { borderColor: '#ef4444' }
                  : undefined
              }
              {...propsSugestao(CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL)}
            />
          </FormField>
        </div>
      )}

      {step === 'filho' && (
        <div className="peticao-form-grid-2">
          <FormField label="Nome da criança" required error={errors.nome_crianca}>
            <input className="input-glass w-full" value={form.nome_crianca || ''} onChange={e => set({ nome_crianca: e.target.value })} style={errors.nome_crianca ? { borderColor: '#ef4444' } : undefined} />
          </FormField>
          <FormField label="Nascimento" required error={errors.data_nascimento_crianca} fieldKey="data_nascimento_crianca">
            <input type="date" className="input-glass w-full" value={toDateInputValue(form.data_nascimento_crianca)} onChange={e => set({ data_nascimento_crianca: e.target.value })} />
          </FormField>
          <FormField label="CPF da criança">
            <input className="input-glass w-full" value={form.cpf_crianca || ''} onChange={e => set({ cpf_crianca: mascaraCPF(e.target.value) })} />
          </FormField>
          <FormField label="Sexo">
            <select className="input-glass w-full" value={form.sexo_crianca || ''} onChange={e => set({ sexo_crianca: e.target.value })}>
              <option value="" style={optStyle}>Não informado</option>
              <option value="masculino" style={optStyle}>Masculino</option>
              <option value="feminino" style={optStyle}>Feminino</option>
            </select>
          </FormField>
        </div>
      )}

      {(step === 'processo' || step === 'dados_gerais') && (
        <>
          <div className="peticao-form-grid-2">
            <FormField label="NB" error={errors.nb}>
              <input className="input-glass w-full" value={form.nb || ''} onChange={e => set({ nb: e.target.value.replace(/[^\d.\-]/g, '') })} />
            </FormField>
            <FormField label="Motivo do indeferimento" required fieldKey={CAMPO_MOTIVO_INDEFERIMENTO}>
              <CampoTextoLongo
                className="input-glass w-full"
                value={form.motivo_inss || ''}
                onChange={e => set({ motivo_inss: e.target.value })}
                {...propsSugestao(CAMPO_MOTIVO_INDEFERIMENTO)}
              />
            </FormField>
          </div>
          <div className="peticao-form-grid-2">
            <FormField label="Data do requerimento" required error={errors.data_requerimento} fieldKey="data_requerimento">
              <input type="date" className="input-glass w-full" value={toDateInputValue(form.data_requerimento)} onChange={e => set({ data_requerimento: e.target.value })} />
            </FormField>
            <FormField label="Data do indeferimento" required error={errors.data_indeferimento} fieldKey="data_indeferimento">
              <input type="date" className="input-glass w-full" value={toDateInputValue(form.data_indeferimento)} onChange={e => set({ data_indeferimento: e.target.value })} />
            </FormField>
          </div>
          <div className="peticao-form-grid-2">
            <FormField label="Protocolo do recurso">
              <input
                className="input-glass w-full"
                value={form.protocolo_recurso || ''}
                onChange={e => {
                  const v = e.target.value
                  set({
                    protocolo_recurso: v,
                    ...(v.trim() || (form.data_recurso || '').trim()
                      ? { houve_recurso: 'sim' }
                      : {}),
                  })
                }}
              />
            </FormField>
            <FormField label="Data do recurso">
              <input
                type="date"
                className="input-glass w-full"
                value={toDateInputValue(form.data_recurso)}
                onChange={e => {
                  const v = e.target.value
                  set({
                    data_recurso: v,
                    ...(v.trim() || (form.protocolo_recurso || '').trim()
                      ? { houve_recurso: 'sim' }
                      : {}),
                  })
                }}
              />
            </FormField>
          </div>
        </>
      )}

      {step === 'provas' && (
        <ProvasChecklist
          provas={provas}
          setProvas={handlers.onSetProvas}
          provasOpcoes={provasOpcoesPorAtividade(
            lerAtividadeSeguradoEspecial(form) || 'agricultor',
          )}
          imagensPreview={imagensPreview}
          handleImagemUpload={handleImagemUpload}
          removerImagem={handlers.onRemoverImagem}
          outrasProvas={form.outras_provas}
          onLimparOutrasProvas={limparOutrasProvas}
        />
      )}

      {step === 'complementos' && (
        <>
          <FormField label="O que mais você quer na petição" fieldKey={CAMPO_INSTRUCOES_PETICAO}>
            <CampoTextoLongo
              className="input-glass w-full"
              value={form.extras || ''}
              onChange={e => set({ extras: e.target.value })}
              placeholder="Tutela de urgência, citar ADI 2110, enfatizar economia familiar…"
              {...propsSugestao(CAMPO_INSTRUCOES_PETICAO)}
            />
          </FormField>
          <FormField label="Histórico e contexto do caso" fieldKey={CAMPO_HISTORICO_FATOS}>
            <CampoTextoLongo
              className="input-glass w-full"
              value={contexto}
              onChange={e => handlers.onContexto(e.target.value)}
              placeholder="Opcional — informação relevante sobre o caso (ex.: trabalha na roça desde criança…)"
              {...propsSugestao(CAMPO_HISTORICO_FATOS)}
            />
          </FormField>
          <FormField label="Observações do cliente (não entram na peça)" fieldKey={CAMPO_OBSERVACOES_CLIENTE}>
            <CampoTextoLongo
              className="input-glass w-full"
              value={observacoes}
              onChange={e => handlers.onObservacoes(e.target.value)}
              {...propsSugestao(CAMPO_OBSERVACOES_CLIENTE)}
            />
          </FormField>
        </>
      )}

      {step === 'personalizacao' && (
        <>
          <CampoPosicaoFolhaRosto
            value={form[CHAVE_FORM_POSICAO_FOLHA]}
            onChange={(posicao) => set({ [CHAVE_FORM_POSICAO_FOLHA]: posicao })}
          />
          <EstiloFormatacao
            estilo={estilo}
            onEstilo={handlers.onEstilo}
            cor={cor}
            onCor={handlers.onCor}
          />
        </>
      )}
    </div>
  )
}
