/**
 * Compactação de histórico do chat IA.
 * - Últimas ~12 mensagens + resumo das anteriores
 * - Ao passar ~70–80k tokens: resume conversa (2–4k tokens) + últimas ~10
 * - Fatos fixos (cliente, NB, decisões) nunca são resumidos
 * - Histórico completo continua salvo no banco; aqui só o payload da API
 */

import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  CHAT_ULTIMAS_APOS_COMPACTAR,
  CHAT_ULTIMAS_MSGS,
  LIMITE_TOKENS_ALERTA,
  LIMITE_TOKENS_COMPACTAR,
  MODELO_AUX,
} from '@/lib/ia/modelos'
import { montarSystemComCache1h, headersCacheEstendido } from '@/lib/ia/cache'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import {
  contarOuEstimarTokens,
  estimarTokensMensagens,
  estimarTokensTexto,
} from '@/lib/ia/tokens'
import { tryCreateAdminClient } from '@/lib/supabase/admin'

export type ChatMsg = { role: 'user' | 'assistant'; content: string }

export type DadosCasoFixos = {
  cliente?: string | null
  cpf?: string | null
  beneficio?: string | null
  nb?: string | null
  decisoes?: string[] | null
  datas?: Record<string, string | null | undefined> | null
  agente?: string | null
  [key: string]: unknown
}

export type ContextoCompactado = {
  messages: ChatMsg[]
  resumiu: boolean
  resumo?: string
  fatosFixos: DadosCasoFixos
  tokensEstimados: number
  fonteTokens: 'api' | 'estimativa'
}

const SYSTEM_COMPACTAR = `Você compacta o histórico de uma conversa jurídica previdenciária para continuar no MESMO chat.
Produza um resumo objetivo de 2–4 mil tokens (máx. ~3500 palavras curtas / ~30–50 frases densas) preservando:
- cliente/caso, NB, decisões já tomadas, pendências, documentos citados, preferências do advogado
NÃO invente. NÃO omita NB, CPF, datas críticas nem decisões finais.
Os FATOS FIXOS abaixo já serão reenviados à parte — você pode referenciá-los, mas foque no restante da conversa.`

export function blocoDadosCasoFixos(dados: DadosCasoFixos | null | undefined): string {
  if (!dados || typeof dados !== 'object') return ''
  const linhas: string[] = [
    'FATOS FIXOS DO CASO (nunca resumir — use sempre, passe inteiros de um resumo para o outro):',
  ]
  if (dados.cliente) linhas.push(`- Cliente: ${dados.cliente}`)
  if (dados.cpf) linhas.push(`- CPF: ${dados.cpf}`)
  if (dados.beneficio) linhas.push(`- Benefício: ${dados.beneficio}`)
  if (dados.nb) linhas.push(`- NB: ${dados.nb}`)
  if (dados.agente) linhas.push(`- Agente escolhido: ${dados.agente}`)
  if (Array.isArray(dados.decisoes) && dados.decisoes.length) {
    for (const d of dados.decisoes.slice(0, 40)) {
      if (d) linhas.push(`- Decisão: ${d}`)
    }
  }
  if (dados.datas && typeof dados.datas === 'object') {
    for (const [k, v] of Object.entries(dados.datas)) {
      if (v) linhas.push(`- ${k}: ${v}`)
    }
  }
  for (const [k, v] of Object.entries(dados)) {
    if (
      ['cliente', 'cpf', 'beneficio', 'nb', 'datas', 'agente', 'decisoes'].includes(k)
    ) {
      continue
    }
    if (v == null || v === '') continue
    if (typeof v === 'object') continue
    linhas.push(`- ${k}: ${String(v)}`)
  }
  return linhas.length > 1 ? linhas.join('\n') : ''
}

/** Mescla fatos fixos preservando valores já existentes. */
export function mesclarFatosFixos(
  base: DadosCasoFixos | null | undefined,
  extra: DadosCasoFixos | null | undefined,
): DadosCasoFixos {
  const out: DadosCasoFixos = { ...(base || {}) }
  if (!extra) return out
  for (const [k, v] of Object.entries(extra)) {
    if (v == null || v === '') continue
    if (k === 'decisoes' && Array.isArray(v)) {
      const prev = Array.isArray(out.decisoes) ? out.decisoes : []
      out.decisoes = [...prev, ...v.map(String)].filter(Boolean).slice(0, 60)
      continue
    }
    if (k === 'datas' && v && typeof v === 'object') {
      out.datas = { ...(out.datas || {}), ...(v as Record<string, string | null>) }
      continue
    }
    if (out[k] == null || out[k] === '') out[k] = v
  }
  return out
}

function montarMsgsComResumo(
  resumo: string,
  recentes: ChatMsg[],
  fatos: DadosCasoFixos,
): ChatMsg[] {
  const blocoFixos = blocoDadosCasoFixos(fatos)
  return [
    {
      role: 'user',
      content: [
        'RESUMO COMPACTADO DA CONVERSA (histórico completo permanece salvo e visível na UI):',
        resumo,
        blocoFixos ? `\n${blocoFixos}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    },
    {
      role: 'assistant',
      content:
        'Entendido. Continuarei com base nesse resumo, nos fatos fixos e nas mensagens recentes.',
    },
    ...recentes,
  ]
}

async function gerarResumoConversa(opts: {
  texto: string
  fatos: DadosCasoFixos
  anthropic: Anthropic
  userId?: string | null
  officeId?: string | null
}): Promise<string> {
  const system = montarSystemComCache1h({
    cacheable: SYSTEM_COMPACTAR,
    dynamic: blocoDadosCasoFixos(opts.fatos) || undefined,
  })
  const res = await opts.anthropic.messages.create(
    {
      model: MODELO_AUX,
      max_tokens: 3500,
      system,
      messages: [
        {
          role: 'user',
          content: `Compacte a conversa abaixo:\n\n${opts.texto.slice(0, 200_000)}`,
        },
      ],
    },
    { headers: headersCacheEstendido() },
  )
  void registrarIaUsage({
    userId: opts.userId ?? null,
    officeId: opts.officeId,
    acao: 'chat_resumo',
    modelo: MODELO_AUX,
    ...usageDeRespostaAnthropic(res.usage),
  })
  const text = res.content
    .filter((b) => b.type === 'text')
    .map((b) => ('text' in b ? b.text : ''))
    .join('')
    .trim()
  return (
    text ||
    '(Resumo das mensagens anteriores indisponível — continue com o contexto recente.)'
  )
}

/**
 * Compacta histórico longo por contagem de mensagens e/ou tokens.
 */
export async function compactarHistoricoChat(opts: {
  messages: ChatMsg[]
  anthropic?: Anthropic
  userId?: string | null
  officeId?: string | null
  fatosFixos?: DadosCasoFixos | null
  resumoExistente?: string | null
  conversationId?: string | null
  systemPrompt?: string
  forcarCompactar?: boolean
}): Promise<ContextoCompactado> {
  const fatos = opts.fatosFixos || {}
  const msgs = opts.messages.filter(
    (m) =>
      (m.role === 'user' || m.role === 'assistant') &&
      String(m.content || '').trim(),
  )

  let working = msgs
  let resumiu = false
  let resumo = opts.resumoExistente?.trim() || undefined

  // 1) Compactação por quantidade de mensagens (~12 recentes)
  if (working.length > CHAT_ULTIMAS_MSGS) {
    const antigas = working.slice(0, -CHAT_ULTIMAS_MSGS)
    const recentes = working.slice(-CHAT_ULTIMAS_MSGS)
    const textoAntigas = antigas
      .map((m) => `${m.role === 'user' ? 'U' : 'A'}: ${String(m.content).slice(0, 2000)}`)
      .join('\n')

    const apiKey = process.env.ANTHROPIC_API_KEY
    if (apiKey && antigas.length) {
      try {
        const anthropic =
          opts.anthropic || new Anthropic({ apiKey })
        resumo = await gerarResumoConversa({
          texto: [resumo, textoAntigas].filter(Boolean).join('\n\n'),
          fatos,
          anthropic,
          userId: opts.userId,
          officeId: opts.officeId,
        })
        working = montarMsgsComResumo(resumo, recentes, fatos)
        resumiu = true
      } catch (err) {
        console.warn('[chat-context] resumo por msgs falhou:', err)
        working = [
          {
            role: 'user',
            content: `RESUMO DAS MENSAGENS ANTERIORES:\n${resumo || '(indisponível)'}`,
          },
          {
            role: 'assistant',
            content: 'Entendido. Continuarei com base nesse resumo e nas mensagens recentes.',
          },
          ...recentes,
        ]
        resumiu = true
      }
    } else {
      working = recentes
      resumiu = true
    }
  }

  // 2) Contagem de tokens — compactar se >= ~80k (alerta ~70k)
  const apiKey = process.env.ANTHROPIC_API_KEY
  const anthropic =
    opts.anthropic || (apiKey ? new Anthropic({ apiKey }) : undefined)

  const asApiMsgs: Anthropic.MessageParam[] = working.map((m) => ({
    role: m.role,
    content: m.content,
  }))

  let tokensInfo = await contarOuEstimarTokens({
    anthropic,
    model: MODELO_AUX,
    system: opts.systemPrompt,
    messages: asApiMsgs,
    fallbackTextos: [blocoDadosCasoFixos(fatos), resumo || ''],
  })

  const precisaPorTokens =
    opts.forcarCompactar ||
    tokensInfo.tokens >= LIMITE_TOKENS_COMPACTAR ||
    (tokensInfo.tokens >= LIMITE_TOKENS_ALERTA && working.length > CHAT_ULTIMAS_APOS_COMPACTAR + 2)

  if (precisaPorTokens && anthropic && working.length > CHAT_ULTIMAS_APOS_COMPACTAR) {
    const antigas = working.slice(0, -CHAT_ULTIMAS_APOS_COMPACTAR)
    const recentes = working.slice(-CHAT_ULTIMAS_APOS_COMPACTAR)
    const texto = antigas
      .map((m) => `${m.role === 'user' ? 'U' : 'A'}: ${String(m.content).slice(0, 2500)}`)
      .join('\n')
    try {
      resumo = await gerarResumoConversa({
        texto: [resumo, texto].filter(Boolean).join('\n\n'),
        fatos,
        anthropic,
        userId: opts.userId,
        officeId: opts.officeId,
      })
      working = montarMsgsComResumo(resumo, recentes, fatos)
      resumiu = true
      tokensInfo = {
        tokens:
          estimarTokensMensagens(working) + estimarTokensTexto(blocoDadosCasoFixos(fatos)),
        fonte: 'estimativa',
      }
    } catch (err) {
      console.warn('[chat-context] compactação por tokens falhou:', err)
    }
  }

  if (resumiu && opts.conversationId) {
    void persistirCompactacaoConversa({
      conversationId: opts.conversationId,
      resumo: resumo || '',
      fatosFixos: fatos,
      tokensEstimados: tokensInfo.tokens,
    })
  }

  return {
    messages: working,
    resumiu,
    resumo,
    fatosFixos: fatos,
    tokensEstimados: tokensInfo.tokens,
    fonteTokens: tokensInfo.fonte,
  }
}

async function persistirCompactacaoConversa(opts: {
  conversationId: string
  resumo: string
  fatosFixos: DadosCasoFixos
  tokensEstimados: number
}): Promise<void> {
  try {
    const sb = tryCreateAdminClient()
    if (!sb) return
    const { error } = await sb
      .from('ia_conversations')
      .update({
        contexto_resumo: opts.resumo.slice(0, 16000),
        fatos_fixos: opts.fatosFixos,
        tokens_estimados: opts.tokensEstimados,
        compactado_em: new Date().toISOString(),
      })
      .eq('id', opts.conversationId)
    if (error) {
      console.warn('[chat-context] persistir compactação:', error.message)
    }
  } catch (err) {
    console.warn('[chat-context] persistir compactação:', err)
  }
}

/** Busca trecho antigo no histórico completo (quando a pergunta cita algo velho). */
export function buscarTrechoNoHistorico(
  historicoCompleto: ChatMsg[],
  consulta: string,
  maxMsgs = 4,
): ChatMsg[] {
  const q = consulta.toLowerCase().trim()
  if (!q || q.length < 4) return []
  const termos = q
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter((t) => t.length >= 4)
    .slice(0, 8)
  if (!termos.length) return []

  const hits: Array<{ i: number; score: number }> = []
  for (let i = 0; i < historicoCompleto.length; i++) {
    const c = String(historicoCompleto[i].content || '').toLowerCase()
    let score = 0
    for (const t of termos) {
      if (c.includes(t)) score += 1
    }
    if (score > 0) hits.push({ i, score })
  }
  hits.sort((a, b) => b.score - a.score || b.i - a.i)
  const idxs = new Set<number>()
  for (const h of hits.slice(0, maxMsgs)) {
    idxs.add(h.i)
    if (h.i > 0) idxs.add(h.i - 1)
  }
  return [...idxs]
    .sort((a, b) => a - b)
    .map((i) => ({
      role: historicoCompleto[i].role,
      content: String(historicoCompleto[i].content).slice(0, 3000),
    }))
}

/** Reduz payload de tool_result ao essencial (campos úteis). */
export function enxugarToolResult(name: string, result: unknown): unknown {
  if (result == null) return result
  if (typeof result !== 'object') return result
  const r = result as Record<string, unknown>

  if (r.error) return { error: r.error }

  switch (name) {
    case 'buscar_clientes': {
      const lista = Array.isArray(r.clientes) ? r.clientes : Array.isArray(r) ? r : null
      if (lista) {
        return {
          clientes: lista.slice(0, 12).map((c) => {
            const x = c as Record<string, unknown>
            return {
              id: x.id,
              name: x.name ?? x.nome,
              cpf: x.cpf,
              city: x.city ?? x.cidade,
            }
          }),
          total: r.total ?? lista.length,
        }
      }
      break
    }
    case 'buscar_documentos': {
      const docs = Array.isArray(r.documentos)
        ? r.documentos
        : Array.isArray(r.docs)
          ? r.docs
          : null
      if (docs) {
        return {
          documentos: docs.slice(0, 10).map((d) => {
            const x = d as Record<string, unknown>
            return {
              id: x.id,
              title: x.title ?? x.titulo,
              agent_type: x.agent_type,
              created_at: x.created_at,
            }
          }),
        }
      }
      break
    }
    case 'criar_peticao':
      return {
        ok: r.ok ?? true,
        agentKey: r.agentKey ?? r.agente,
        clienteId: r.clienteId,
        clienteNome: r.clienteNome,
        campos: r.campos,
      }
    case 'gerar_peticao_seguro_defeso': {
      const dados =
        r.dados && typeof r.dados === 'object'
          ? (r.dados as Record<string, unknown>)
          : r
      const status = String(dados.status || '')
      if (status === 'faltando') {
        const faltantes = Array.isArray(dados.faltantes) ? dados.faltantes : []
        return {
          ok: true,
          status: 'faltando',
          mensagem: r.mensagem || r.prompt,
          faltantes: faltantes.map((f) => {
            const x = f as Record<string, unknown>
            const opcoes = Array.isArray(x.opcoes)
              ? x.opcoes.map((o) => String(o)).filter(Boolean)
              : undefined
            return {
              campo: String(x.campo || ''),
              label: String(x.label || x.campo || ''),
              ...(opcoes?.length ? { opcoes } : {}),
            }
          }),
          // Sem rascunho/PII — o cliente reenvia o rascunho no body.
        }
      }
      if (status === 'erro' || r.ok === false || r.status === 'error') {
        const problemas = Array.isArray(dados.problemas) ? dados.problemas : []
        return {
          ok: false,
          status: 'erro',
          codigo: r.codigo || 'validacao',
          mensagem: String(r.mensagem || r.prompt || 'Dados inválidos'),
          problemas: problemas.map((p) => {
            if (typeof p === 'string') return { path: p, label: p, mensagem: '' }
            const x = p as Record<string, unknown>
            return {
              path: String(x.path || ''),
              label: String(x.label || x.path || ''),
              mensagem: String(x.mensagem || ''),
            }
          }),
        }
      }
      if (status === 'gerado') {
        const resumo =
          dados.resumo && typeof dados.resumo === 'object'
            ? (dados.resumo as Record<string, unknown>)
            : null
        // Sem href/avisos — o modelo não deve ecoar link cru nem avisos (só o cartão).
        return {
          ok: true,
          status: 'gerado',
          mensagem: 'Prontos: petição e folha de rosto',
          documentId: dados.documentId ? String(dados.documentId) : null,
          title: dados.title ? String(dados.title) : null,
          resumo: resumo
            ? {
                nome: resumo.nome ? String(resumo.nome) : '',
                der: resumo.der ? String(resumo.der) : '',
                valor: resumo.valor ? String(resumo.valor) : '',
              }
            : null,
        }
      }
      return {
        ok: r.ok !== false,
        status: status || 'ok',
        mensagem: r.mensagem || r.prompt || '',
        documentId: dados.documentId || r.documentId || null,
      }
    }
    case 'listar_modelos':
      if (Array.isArray(r.modelos)) {
        return {
          ui: r.ui,
          prompt: r.prompt,
          modelos: (r.modelos as Record<string, unknown>[]).slice(0, 15).map((m) => ({
            id: m.id,
            nome: m.nome ?? m.title,
            tipo: m.tipo,
            origem: m.origem,
            pessoal: m.pessoal,
          })),
        }
      }
      break
    case 'clonar_modelo_pessoal':
    case 'usar_modelo_pessoal':
      return {
        ui: r.ui,
        prompt: r.prompt,
        modelo_id: r.modelo_id,
        modelo: r.modelo,
        variaveis: Array.isArray(r.variaveis)
          ? (r.variaveis as unknown[]).slice(0, 40)
          : undefined,
        valores: r.valores,
        cliente_id: r.cliente_id,
        cliente_nome: r.cliente_nome,
        aviso_pdf: r.aviso_pdf,
        aviso: r.aviso,
        abrir_upload: r.abrir_upload,
        salvo: r.salvo,
        mensagem: r.mensagem,
        error: r.error,
      }
    default:
      break
  }

  const json = JSON.stringify(result)
  if (json.length <= 4000) return result
  try {
    return JSON.parse(json.slice(0, 4000) + '…')
  } catch {
    return { truncated: true, preview: json.slice(0, 2000) }
  }
}

export async function carregarEstadoCompactacao(
  conversationId: string,
  supabase?: SupabaseClient | null,
): Promise<{
  contexto_resumo: string | null
  fatos_fixos: DadosCasoFixos
  tokens_estimados: number | null
} | null> {
  try {
    const sb = supabase || tryCreateAdminClient()
    if (!sb) return null
    const { data, error } = await sb
      .from('ia_conversations')
      .select('contexto_resumo, fatos_fixos, tokens_estimados')
      .eq('id', conversationId)
      .maybeSingle()
    if (error || !data) return null
    return {
      contexto_resumo: data.contexto_resumo ? String(data.contexto_resumo) : null,
      fatos_fixos: (data.fatos_fixos || {}) as DadosCasoFixos,
      tokens_estimados:
        data.tokens_estimados != null ? Number(data.tokens_estimados) : null,
    }
  } catch {
    return null
  }
}
