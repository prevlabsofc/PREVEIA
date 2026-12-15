/**
 * Tipos de mensagem do chat IA Geral (texto + form_step + tool_card).
 * Persistidos em ia_conversations.messages (jsonb) — sem migration.
 */

import type { PeticaoFormStepData } from '@/lib/agentes/peticao-chat-fluxo'
import type { AlertaRevisao, CienciaAlerta } from '@/lib/ia/revisao-pre-geracao'
import type { ClienteToolCard, DocumentoToolCard } from '@/lib/ia/tools'
import type { AgenteDetectado } from '@/lib/ia/detectar-agente'

export type IaToolCard =
  | {
      kind: 'escolher_cliente' | 'confirmar_cliente'
      prompt: string
      clientes: ClienteToolCard[]
      status?: 'active' | 'done'
      escolhidoId?: string
    }
  | {
      kind: 'listar_documentos'
      prompt: string
      documentos: DocumentoToolCard[]
      clienteNome?: string | null
      status?: 'active' | 'done'
      escolhidoId?: string
    }
  | {
      kind: 'documento_aberto'
      prompt?: string
      documento: {
        id: string
        title: string
        agentType?: string | null
        clientName?: string | null
        createdAt?: string
        fileUrl?: string | null
        trecho?: string
        temContent?: boolean
      }
      status?: 'active' | 'done'
    }
  | {
      kind: 'listar_modelos'
      prompt: string
      modelos: Array<{ id: string; nome: string; tipo: string; origem: string }>
      status?: 'active' | 'done'
    }
  | {
      kind: 'criar_peticao'
      prompt: string
      agente: AgenteDetectado
      dados: Record<string, string>
      clienteId?: string | null
      status?: 'active' | 'done'
    }
  | {
      kind: 'editar_documento'
      prompt: string
      documentoId?: string | null
      instrucoes: string
      documento?: Record<string, unknown> | null
      status?: 'active' | 'pending' | 'done' | 'cancelled'
    }
  | {
      kind: 'revisao'
      prompt: string
      alertas: AlertaRevisao[]
      agentKey?: string | null
      formSnapshot?: Record<string, string>
      status?: 'active' | 'corrigido' | 'assumido' | 'cancelled'
      ciencia?: CienciaAlerta
    }
  | {
      kind: 'analise_anexo'
      prompt: string
      analise: {
        tipoPeca?: string | null
        beneficio?: string | null
        partes?: string[]
        juizo?: string | null
        dadosEncontrados?: Record<string, string>
        faltandoOuErrado?: string[]
        resumo?: string
        nomeArquivo?: string
      }
      acaoPendente?: 'corrigir' | 'atualizar' | 'adaptar' | 'gerar_nova' | null
      status?: 'pending' | 'confirmed' | 'cancelled'
    }
  | {
      kind: 'usar_modelo_pessoal'
      prompt: string
      modeloId?: string | null
      modeloNome?: string | null
      autorNome?: string | null
      abrirUpload?: boolean
      status?: 'active' | 'done' | 'cancelled'
    }
  | {
      kind: 'preencher_modelo_pessoal'
      prompt: string
      modeloId: string
      modeloNome: string
      autorNome?: string | null
      avisoPdf?: boolean
      aviso?: string | null
      previewClone?: string | null
      versao?: number
      variaveis: Array<{
        chave: string
        rotulo: string
        origem?: string | null
        valorExemplo?: string | null
      }>
      valores: Record<string, string>
      clienteId?: string | null
      clienteNome?: string | null
      status?: 'active' | 'done' | 'cancelled' | 'gerado'
      downloadNome?: string | null
    }
  | {
      kind: 'importar_clientes'
      prompt: string
      clientesCount: number
      fileName?: string | null
      headers?: string[]
      mapping?: Record<string, string>
      /** Linhas já parseadas (podem ser grandes — UI abre modal). */
      linhas?: unknown[]
      status?: 'active' | 'done' | 'cancelled'
      resultado?: {
        importId?: string
        mensagem?: string
      }
    }
  | {
      kind: 'erro_cota'
      prompt: string
      status?: 'active' | 'done'
    }
  | {
      kind: 'cadastro_incompleto'
      prompt: string
      nomeArea?: string
      status?: 'active' | 'done'
    }
  | {
      kind: 'avaliacao_peca'
      prompt: string
      documentId?: string | null
      modo: 'avaliar' | 'juiz' | 'inss'
      /** Avaliação já carregada (após /api/peticao-avaliar). */
      avaliacao?: import('@/lib/ia/avaliacao-peca').AvaliacaoPeca | null
      comparacao?: string | null
      /** Texto da peça quando veio de anexo (sem documentId). */
      textoPeticao?: string | null
      anexosTexto?: string | null
      agentType?: string | null
      status?: 'loading' | 'ready' | 'error' | 'cancelled'
      erro?: string | null
    }
  | {
      /** Cartão de confirmação de ação do chat (F2-01). */
      kind: 'confirmar_acao'
      prompt: string
      acao: string
      token: string
      expiresAt?: string | null
      cota?: {
        tipo: string
        quantidade: number
        usado: number
        limite: number
      } | null
      status?: 'pending' | 'done' | 'cancelled' | 'error'
    }
  | {
      /** Resultado de ação executada (com link e Desfazer opcional). */
      kind: 'resultado_acao'
      prompt: string
      acao: string
      ok: boolean
      href?: string | null
      hrefLabel?: string | null
      undoToken?: string | null
      undoExpiresAt?: string | null
      /** Chips de próximo passo (enviam mensagem no chat). */
      chips?: Array<{ label: string; value: string; primary?: boolean }>
      status?: 'done' | 'error' | 'undone'
    }
  | {
      kind: 'aviso_documento'
      prompt: string
      status?: 'active' | 'done'
    }
  | {
      /** Desambiguação Seguro-Defeso (pescador) vs. seguro-desemprego CLT. */
      kind: 'desambiguar_seguro'
      prompt: string
      status?: 'active' | 'done'
      escolhido?: 'seguro_defeso' | 'seguro_desemprego_clt'
    }
  | {
      /** Card compacto de coleta Seguro-Defeso antes do formulário completo. */
      kind: 'coleta_seguro_defeso'
      prompt: string
      dados: Record<string, string>
      clienteId?: string | null
      status?: 'active' | 'done'
    }
  | {
      /** Faltam campos obrigatórios — aguardar complemento do advogado. */
      kind: 'seguro_defeso_faltando'
      prompt: string
      faltantes: Array<{ campo: string; label: string; opcoes?: string[] }>
      /** Labels dos sim/não que serão assumidos como Não. */
      assumirNao?: string[]
      rascunho: Record<string, string>
      /** Mostrar chips capa vs separada. */
      perguntarFolha?: boolean
      status?: 'active' | 'done'
    }
  | {
      /** Faltam campos — Salário-Maternidade. */
      kind: 'salario_maternidade_faltando'
      prompt: string
      faltantes: Array<{ campo: string; label: string; opcoes?: string[] }>
      rascunho: Record<string, string>
      agentType?: string | null
      perguntarFolha?: boolean
      status?: 'active' | 'done'
    }
  | {
      /** Petição SM gerada no chat. */
      kind: 'salario_maternidade_gerado'
      prompt: string
      documentId: string | null
      title: string
      formData: Record<string, string>
      texto?: string | null
      agentType?: string | null
      hrefResultado?: string | null
      status?: 'active' | 'done' | 'error'
      erro?: string | null
    }
  | {
      /** Petição + folha geradas no chat (mesmo motor do formulário). */
      kind: 'seguro_defeso_gerado'
      prompt: string
      documentId: string | null
      title: string
      formData: Record<string, string>
      texto?: string | null
      resumo?: { nome: string; der: string; valor: string } | null
      avisoTeste?: string | null
      avisoFiguras?: string | null
      /** Avisos unificados (teste/figuras etc.) — caixa recolhível na UI. */
      avisos?: string[]
      arquivos?: {
        peticaoDocx?: boolean
        folhaRostoDocx?: boolean
        zip?: boolean
      }
      linhaAssumidos?: string | null
      hrefResultado?: string | null
      status?: 'active' | 'done' | 'error'
      erro?: string | null
      /** 401 real — UI mostra «Entrar de novo». */
      codigo?: 'unauthorized' | null
    }

export type IaMessage = {
  role: 'user' | 'assistant'
  content: string
  /** Ausente ou 'text' = bolha normal; 'form_step' = caixinha; 'tool_card' = resultado de ferramenta. */
  type?: 'text' | 'form_step' | 'tool_card'
  formStep?: PeticaoFormStepData
  toolCard?: IaToolCard
  /** Anexos enviados com a mensagem do usuário. */
  attachments?: Array<{
    id: string
    name: string
    mime: string
    size: number
    path?: string
    kind: string
    url?: string | null
    previewUrl?: string | null
  }>
  /** Memória leve da conversa (ids recentes) — opcional no assistant. */
  memoria?: {
    clienteId?: string | null
    clienteNome?: string | null
    documentoIds?: string[]
    anexos?: Array<{ id?: string; name: string; mime?: string; path: string; kind?: string }>
    modeloPessoalId?: string | null
  }
  /** Resposta cortada por max_tokens na API — exibir aviso + Continuar. */
  respostaInterrompida?: boolean
}

const MARCA_RESPOSTA_INTERROMPIDA =
  '\n\n---\n_Resposta interrompida. Use “Continuar” para seguir ou “Tentar de novo”._'

export function marcarConteudoInterrompido(content: string): string {
  const base = String(content || '')
  if (base.includes('Resposta interrompida')) return base
  return base + MARCA_RESPOSTA_INTERROMPIDA
}

export function isFormStepMessage(m: IaMessage): m is IaMessage & { formStep: PeticaoFormStepData } {
  return m.type === 'form_step' && !!m.formStep
}

export function isToolCardMessage(m: IaMessage): m is IaMessage & { toolCard: IaToolCard } {
  return m.type === 'tool_card' && !!m.toolCard
}

/** Conteúdo textual seguro para enviar à API de consultoria (ignora form_steps brutos). */
export function messagesParaConsultora(msgs: IaMessage[]): { role: 'user' | 'assistant'; content: string }[] {
  return msgs
    .filter((m) => {
      if (m.role === 'user') return (m.content || '').trim().length > 0
      if (m.type === 'form_step') {
        return (m.content || '').trim().length > 0
      }
      if (m.type === 'tool_card' && m.toolCard) {
        return true
      }
      return (m.content || '').trim().length > 0
    })
    .map((m) => {
      if (m.type === 'tool_card' && m.toolCard) {
        return {
          role: m.role as 'user' | 'assistant',
          content: `[CARD:${m.toolCard.kind}] ${m.content}\n${JSON.stringify(resumoCard(m.toolCard)).slice(0, 2000)}`,
        }
      }
      return { role: m.role as 'user' | 'assistant', content: m.content }
    })
}

function resumoCard(card: IaToolCard): unknown {
  switch (card.kind) {
    case 'escolher_cliente':
    case 'confirmar_cliente':
      return {
        prompt: card.prompt,
        clientes: card.clientes.map((c) => ({
          id: c.id,
          name: c.name,
          cpf: c.cpfMascarado,
          cidade: c.cidade,
          peticoes: c.peticoesCount,
        })),
        escolhidoId: card.escolhidoId,
      }
    case 'listar_documentos':
      return {
        prompt: card.prompt,
        docs: card.documentos.map((d) => ({
          id: d.id,
          title: d.title,
          tipo: d.tipoLabel,
          data: d.createdAt,
          autor: d.autorNome,
        })),
        escolhidoId: card.escolhidoId,
      }
    case 'documento_aberto':
      return { id: card.documento.id, title: card.documento.title }
    case 'criar_peticao':
      return { agente: card.agente.agentKey, dados: card.dados }
    case 'revisao':
      return { alertas: card.alertas.map((a) => a.id), status: card.status }
    case 'analise_anexo':
      return { analise: card.analise, status: card.status }
    case 'importar_clientes':
      return {
        prompt: card.prompt,
        count: card.clientesCount,
        file: card.fileName,
        status: card.status,
      }
    case 'usar_modelo_pessoal':
      return {
        prompt: card.prompt,
        modeloId: card.modeloId,
        modeloNome: card.modeloNome,
        abrirUpload: card.abrirUpload,
        status: card.status,
      }
    case 'preencher_modelo_pessoal':
      return {
        prompt: card.prompt,
        modeloId: card.modeloId,
        modeloNome: card.modeloNome,
        campos: card.variaveis.map((v) => v.rotulo || v.chave),
        clienteId: card.clienteId,
        valores: card.valores,
        status: card.status,
      }
    case 'listar_modelos':
      return {
        prompt: card.prompt,
        modelos: card.modelos.slice(0, 12).map((m) => ({
          id: m.id,
          nome: m.nome,
          origem: m.origem,
        })),
        status: card.status,
      }
    case 'avaliacao_peca':
      return {
        prompt: card.prompt,
        documentId: card.documentId,
        modo: card.modo,
        status: card.status,
        nota: card.avaliacao?.notaGeral,
      }
    case 'confirmar_acao':
      return {
        prompt: card.prompt,
        acao: card.acao,
        status: card.status,
      }
    case 'resultado_acao':
      return {
        prompt: card.prompt,
        acao: card.acao,
        ok: card.ok,
        href: card.href,
        status: card.status,
      }
    case 'aviso_documento':
      return { prompt: card.prompt, status: card.status }
    case 'seguro_defeso_faltando':
    case 'salario_maternidade_faltando':
      return {
        prompt: card.prompt,
        faltantes: card.faltantes.map((f) => f.label),
        status: card.status,
      }
    case 'seguro_defeso_gerado':
      return {
        prompt: card.prompt,
        documentId: card.documentId,
        title: card.title,
        resumo: card.resumo,
        avisos: card.avisos,
        status: card.status,
      }
    case 'salario_maternidade_gerado':
      return {
        prompt: card.prompt,
        documentId: card.documentId,
        title: card.title,
        status: card.status,
      }
    default:
      return { kind: card.kind }
  }
}

/** Extrai memória mais recente da conversa. */
export function memoriaDaConversa(msgs: IaMessage[]): {
  clienteId?: string | null
  clienteNome?: string | null
  documentoIds: string[]
  anexos: Array<{ id?: string; name: string; mime?: string; path: string; kind?: string }>
  modeloPessoalId?: string | null
} {
  let clienteId: string | null | undefined
  let clienteNome: string | null | undefined
  let modeloPessoalId: string | null | undefined
  const documentoIds: string[] = []
  const anexos: Array<{ id?: string; name: string; mime?: string; path: string; kind?: string }> = []

  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i]
    if (m.memoria) {
      if (clienteId == null && m.memoria.clienteId) clienteId = m.memoria.clienteId
      if (clienteNome == null && m.memoria.clienteNome) clienteNome = m.memoria.clienteNome
      if (m.memoria.documentoIds) {
        for (const id of m.memoria.documentoIds) {
          if (!documentoIds.includes(id)) documentoIds.push(id)
        }
      }
    }
    if (m.attachments?.length) {
      for (const a of m.attachments) {
        if (!a.path) continue
        if (anexos.some((x) => x.path === a.path)) continue
        anexos.push({
          id: a.id,
          name: a.name,
          mime: a.mime,
          path: a.path,
          kind: a.kind,
        })
      }
    }
    if (isFormStepMessage(m) && m.formStep.documentId) {
      const id = m.formStep.documentId
      if (!documentoIds.includes(id)) documentoIds.unshift(id)
    }
    if (isToolCardMessage(m)) {
      const c = m.toolCard
      if (
        (c.kind === 'escolher_cliente' || c.kind === 'confirmar_cliente') &&
        c.escolhidoId &&
        !clienteId
      ) {
        clienteId = c.escolhidoId
        clienteNome = c.clientes.find((x) => x.id === c.escolhidoId)?.name || null
      }
      if (c.kind === 'listar_documentos' && c.escolhidoId) {
        if (!documentoIds.includes(c.escolhidoId)) documentoIds.unshift(c.escolhidoId)
      }
      if (c.kind === 'documento_aberto') {
        if (!documentoIds.includes(c.documento.id)) documentoIds.unshift(c.documento.id)
      }
      if (
        (c.kind === 'preencher_modelo_pessoal' || c.kind === 'usar_modelo_pessoal') &&
        !modeloPessoalId
      ) {
        const mid =
          c.kind === 'preencher_modelo_pessoal'
            ? c.modeloId
            : c.modeloId
        if (mid) modeloPessoalId = mid
      }
    }
  }

  return {
    clienteId,
    clienteNome,
    documentoIds: documentoIds.slice(0, 12),
    anexos: anexos.slice(0, 8),
    modeloPessoalId,
  }
}
