/**
 * Geração e atualização de títulos do histórico da IA Geral.
 * Respeita title_locked; nunca deixa "Nova conversa" / "Gerar petição" como título final.
 */

import type { IaMessage } from '@/lib/ia-message'
import { isFormStepMessage, isToolCardMessage } from '@/lib/ia-message'

export type ConversationType = 'peticao' | 'busca' | 'duvida'

export const TITULOS_PROVISORIOS = [
  'Nova conversa',
  'Gerar petição',
  'Petição gerada',
] as const

/** Títulos curtos por agent_key (para "{Tipo} · {Cliente}"). */
const TITULO_AGENTE: Record<string, string> = {
  'salario-maternidade-rural': 'Salário-Maternidade Rural',
  'salario-maternidade-ci': 'Salário-Maternidade CI',
  'salario-maternidade-facultativa': 'Salário-Maternidade Facultativa',
  'salario-maternidade-clt': 'Salário-Maternidade CLT',
  'apos-idade-rural-mulher': 'Aposentadoria Rural Mulher',
  'apos-idade-rural-homem': 'Aposentadoria Rural Homem',
  'apos-rural-pescador': 'Aposentadoria Rural Pescador',
  'apos-rural-garimpeiro': 'Aposentadoria Rural Garimpeiro',
  'apos-tempo-contribuicao': 'Aposentadoria Tempo Contribuição',
  'apos-idade-urbana': 'Aposentadoria Idade Urbana',
  'apos-especial': 'Aposentadoria Especial',
  'apos-invalidez': 'Aposentadoria por Invalidez',
  'auxilio-doenca': 'Auxílio-Doença',
  'bpc-loas': 'BPC/LOAS',
  'bpc-loas-idoso': 'BPC/LOAS Idoso',
  'pensao-morte-rural': 'Pensão por Morte Rural',
  'pensao-morte-urbano': 'Pensão por Morte Urbana',
  'seguro-defeso-pescador-ribeirinho': 'Seguro-Defeso',
}

const MAX_TITULO = 72

export function ehTituloProvisorio(title: string | null | undefined): boolean {
  const t = (title || '').trim()
  if (!t) return true
  if (TITULOS_PROVISORIOS.some((p) => p.toLowerCase() === t.toLowerCase())) return true
  // Primeiros caracteres literais do chip / fallback antigo
  if (/^gerar peti/i.test(t)) return true
  if (/^nova conversa/i.test(t)) return true
  return false
}

export function encurtarTituloAgente(agentKey?: string | null, agentNome?: string | null): string {
  if (agentKey && TITULO_AGENTE[agentKey]) return TITULO_AGENTE[agentKey]
  const nome = (agentNome || '').trim()
  if (!nome) return 'Petição'
  return nome
    // Só corta subtítulo após travessão tipográfico — hífen ASCII (Seguro-Defeso) fica.
    .replace(/\s*[—–]\s*.*$/, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/\s+Segurada Especial Rural$/i, ' Rural')
    .replace(/\s+Segurada Facultativa$/i, ' Facultativa')
    .replace(/\s+Contribuinte Individual$/i, ' CI')
    .replace(/\s+por Incapacidade Temporária.*$/i, '-Doença')
    .replace(/\s+Pessoa com Deficiência$/i, '')
    .replace(/\s+Idoso.*$/i, ' Idoso')
    .trim()
    .slice(0, 48) || 'Petição'
}

export function tituloPeticao(tipo: string, cliente?: string | null): string {
  const t = (tipo || 'Petição').trim()
  const c = (cliente || '').trim()
  if (c) return limitarTitulo(`${t} · ${c}`)
  return limitarTitulo(t)
}

export function tituloBusca(clienteNome: string): string {
  const nome = clienteNome.trim() || 'cliente'
  return limitarTitulo(`Petições da ${nome}`)
}

export function limitarTitulo(s: string, max = MAX_TITULO): string {
  const limpo = s.replace(/\s+/g, ' ').trim()
  if (limpo.length <= max) return limpo
  return `${limpo.slice(0, max - 1).trimEnd()}…`
}

/** Heurística local para dúvida (sem chamar a API). */
export function tituloDuvidaHeuristico(pergunta: string): string {
  let t = pergunta.trim().replace(/\?+$/, '').replace(/\s+/g, ' ')
  // Atalho só quando a pergunta é curta e centrada no benefício (evita “Seguro” genérico).
  const palavrasOriginais = t.split(/\s+/).filter(Boolean)
  if (
    palavrasOriginais.length <= 6 &&
    /^(o\s+que\s+(é|e)\s+)?(o\s+)?seguro[\s-]*defeso\b/i.test(t)
  ) {
    return limitarTitulo('Seguro-Defeso', 56)
  }
  // Remove imperativos / pedidos de formato
  t = t.replace(
    /^(qual|quais|como|quando|onde|o que|me diga|explique|fale sobre|resuma|descreva|defina)\s+/i,
    '',
  )
  t = t.replace(/^(em\s+)?(\d+|dois|tres|três|quatro|cinco)\s+par[aá]grafos?\s+/i, '')
  t = t.replace(/^(de\s+forma\s+)?(resumida|simples|objetiva|clara)\s+/i, '')
  t = t.replace(/^(sobre|acerca\s+de|quanto\s+a[os]?)\s+/i, '')
  t = t.replace(/^(a|o|as|os|um|uma)\s+/i, '')
  // Capitaliza primeira letra
  if (t) t = t.charAt(0).toUpperCase() + t.slice(1)
  const palavras = t.split(/\s+/).filter(Boolean).slice(0, 8).join(' ')
  return limitarTitulo(palavras || 'Dúvida jurídica', 56)
}

export type ContextoTitulo = {
  agentKey?: string | null
  agentNome?: string | null
  clienteNome?: string | null
  documentGenerated?: boolean
}

/** Infere tipo e título sugerido a partir das mensagens + contexto opcional. */
export function inferirTituloDaConversa(
  messages: IaMessage[],
  ctx: ContextoTitulo = {},
): { type: ConversationType; title: string; documentGenerated: boolean } {
  let agentKey = ctx.agentKey || null
  let agentNome = ctx.agentNome || null
  let clienteNome = ctx.clienteNome || null
  let documentGenerated = Boolean(ctx.documentGenerated)
  let isPeticao = false
  let isBusca = false
  let clienteBusca: string | null = null

  for (const m of messages) {
    if (isFormStepMessage(m)) {
      isPeticao = true
      if (m.formStep.agentKey) agentKey = m.formStep.agentKey
      if (m.formStep.agentNome) agentNome = m.formStep.agentNome
      const nomeForm = m.formStep.formData?.nome?.trim()
      if (nomeForm) clienteNome = nomeForm
      if (m.formStep.documentId || m.formStep.step === 'resultado') {
        if (m.formStep.documentId || (m.formStep.status === 'done' && !m.formStep.error)) {
          documentGenerated = Boolean(m.formStep.documentId) || documentGenerated
        }
      }
    }
    if (isToolCardMessage(m)) {
      const c = m.toolCard
      if (c.kind === 'criar_peticao') {
        isPeticao = true
        if (c.agente?.agentKey) agentKey = c.agente.agentKey
        if (c.agente?.agentNome) agentNome = c.agente.agentNome
        if (c.dados?.nome) clienteNome = c.dados.nome
      }
      if (c.kind === 'coleta_seguro_defeso' || c.kind === 'desambiguar_seguro') {
        isPeticao = true
        agentKey = agentKey || 'seguro-defeso-pescador-ribeirinho'
        agentNome = agentNome || 'Seguro-Defeso'
        if (c.kind === 'coleta_seguro_defeso' && c.dados?.nome) {
          const n = String(c.dados.nome).trim()
          if (n && !/^\[PENDENTE/i.test(n)) clienteNome = n
        }
      }
      if (c.kind === 'listar_documentos') {
        isBusca = true
        const fromDocs = c.documentos?.find((d) => d.clientName)?.clientName
        if (c.clienteNome) clienteBusca = c.clienteNome
        else if (fromDocs) clienteBusca = fromDocs
      }
      if (c.kind === 'documento_aberto' && c.documento?.clientName) {
        isBusca = true
        clienteBusca = c.documento.clientName
      }
    }
    if (m.memoria?.clienteNome) {
      clienteNome = clienteNome || m.memoria.clienteNome
    }
  }

  // Detecta busca pelo texto do usuário
  const primeiraUser = messages.find((m) => m.role === 'user' && (m.content || '').trim())
  const pergunta = (primeiraUser?.content || '').trim()
  if (!isPeticao && !isBusca && /peti[cç][oõ]es?\s+(da|do|de)\s+/i.test(pergunta)) {
    isBusca = true
    const m = pergunta.match(/peti[cç][oõ]es?\s+(?:da|do|de)\s+(.+?)(?:\?|$)/i)
    if (m?.[1]) clienteBusca = m[1].trim().replace(/[?.!,;]+$/, '')
  }

  if (isPeticao || agentKey) {
    const tipo = encurtarTituloAgente(agentKey, agentNome)
    return {
      type: 'peticao',
      title: tituloPeticao(tipo, clienteNome),
      documentGenerated,
    }
  }

  if (isBusca) {
    return {
      type: 'busca',
      title: tituloBusca(clienteBusca || clienteNome || extrairNomeDaPergunta(pergunta) || 'cliente'),
      documentGenerated,
    }
  }

  return {
    type: 'duvida',
    title: pergunta ? tituloDuvidaHeuristico(pergunta) : 'Dúvida jurídica',
    documentGenerated,
  }
}

function extrairNomeDaPergunta(pergunta: string): string | null {
  const m = pergunta.match(/peti[cç][oõ]es?\s+(?:da|do|de)\s+(.+?)(?:\?|$)/i)
  return m?.[1]?.trim().replace(/[?.!,;]+$/, '') || null
}

/**
 * Decide se deve atualizar o título automaticamente.
 * - Nunca se title_locked
 * - Sempre se título atual é provisório
 * - Ou se o novo título é "mais claro" (petição com cliente, busca com nome, etc.)
 */
export function deveAtualizarTituloAutomatico(opts: {
  titleLocked?: boolean | null
  tituloAtual?: string | null
  tituloNovo: string
  typeAtual?: ConversationType | null
  typeNovo: ConversationType
}): boolean {
  if (opts.titleLocked) return false
  const novo = (opts.tituloNovo || '').trim()
  if (!novo || ehTituloProvisorio(novo)) return false

  const atual = (opts.tituloAtual || '').trim()
  if (!atual || ehTituloProvisorio(atual)) return true
  if (atual === novo) return false

  // Petição: atualiza quando passa a ter " · Cliente" ou tipo ficou claro
  if (opts.typeNovo === 'peticao') {
    const atualTemCliente = atual.includes('·')
    const novoTemCliente = novo.includes('·')
    if (novoTemCliente && !atualTemCliente) return true
    if (opts.typeAtual !== 'peticao') return true
    // Atualiza se o tipo mudou (ex.: de "Gerar petição" já tratado; ou agente genérico → específico)
    if (novoTemCliente && atualTemCliente && novo !== atual) {
      // Só sobrescreve se o prefixo (tipo) mudou ou o cliente mudou — ok atualizar
      return true
    }
    if (!atualTemCliente && novo !== atual) return true
  }

  if (opts.typeNovo === 'busca' && opts.typeAtual !== 'busca') return true
  if (opts.typeNovo === 'busca' && /^Petições da /i.test(novo) && !/^Petições da /i.test(atual)) return true

  // Dúvida: provisório → primeiro título; depois permite refinar (heurística → API)
  if (opts.typeNovo === 'duvida') {
    if (novo !== atual && novo.split(/\s+/).filter(Boolean).length >= 2) return true
  }
  return false
}

/** Texto buscável do conteúdo das mensagens (título + conteúdo). */
export function textoBuscaMensagens(messages: IaMessage[] | null | undefined): string {
  if (!messages?.length) return ''
  const partes: string[] = []
  for (const m of messages) {
    if (m.content) partes.push(m.content)
    if (isFormStepMessage(m)) {
      const f = m.formStep
      if (f.agentNome) partes.push(f.agentNome)
      if (f.formData?.nome) partes.push(f.formData.nome)
      if (f.resultText) partes.push(f.resultText.slice(0, 500))
    }
    if (isToolCardMessage(m)) {
      const c = m.toolCard
      if ('prompt' in c && c.prompt) partes.push(c.prompt)
      if (c.kind === 'listar_documentos') {
        if (c.clienteNome) partes.push(c.clienteNome)
        for (const d of c.documentos || []) {
          if (d.title) partes.push(d.title)
          if (d.clientName) partes.push(d.clientName)
        }
      }
      if (c.kind === 'documento_aberto' && c.documento) {
        partes.push(c.documento.title)
        if (c.documento.clientName) partes.push(c.documento.clientName)
      }
    }
  }
  return partes.join(' ').toLowerCase()
}

export type GrupoDataKey = 'hoje' | 'ontem' | '7dias' | 'antigas'

export function chaveGrupoData(iso: string, agora = new Date()): GrupoDataKey {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'antigas'

  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate())
  const hoje = startOfDay(agora)
  const dia = startOfDay(d)
  const diffMs = hoje.getTime() - dia.getTime()
  const diffDias = Math.round(diffMs / 86_400_000)

  if (diffDias <= 0) return 'hoje'
  if (diffDias === 1) return 'ontem'
  if (diffDias < 7) return '7dias'
  return 'antigas'
}

export const LABEL_GRUPO_DATA: Record<GrupoDataKey, string> = {
  hoje: 'Hoje',
  ontem: 'Ontem',
  '7dias': 'Últimos 7 dias',
  antigas: 'Mais antigas',
}

export const ORDEM_GRUPO_DATA: GrupoDataKey[] = ['hoje', 'ontem', '7dias', 'antigas']
