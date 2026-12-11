/**
 * Chat enxuto: após 10 mensagens, resume as antigas e envia
 * resumo + últimas 6. Dados do caso ficam SEMPRE fixos no system.
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_RAPIDO } from '@/lib/ia/models'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'

export type ChatMsg = { role: 'user' | 'assistant'; content: string }

export type DadosCasoFixos = {
  cliente?: string | null
  cpf?: string | null
  beneficio?: string | null
  datas?: Record<string, string | null | undefined> | null
  agente?: string | null
  [key: string]: unknown
}

const LIMITE_ANTES_RESUMO = 10
const ULTIMAS_MANTER = 6

export function blocoDadosCasoFixos(dados: DadosCasoFixos | null | undefined): string {
  if (!dados || typeof dados !== 'object') return ''
  const linhas: string[] = ['DADOS DO CASO EM ANDAMENTO (nunca resumir — use sempre):']
  if (dados.cliente) linhas.push(`- Cliente: ${dados.cliente}`)
  if (dados.cpf) linhas.push(`- CPF: ${dados.cpf}`)
  if (dados.beneficio) linhas.push(`- Benefício: ${dados.beneficio}`)
  if (dados.agente) linhas.push(`- Agente escolhido: ${dados.agente}`)
  if (dados.datas && typeof dados.datas === 'object') {
    for (const [k, v] of Object.entries(dados.datas)) {
      if (v) linhas.push(`- ${k}: ${v}`)
    }
  }
  for (const [k, v] of Object.entries(dados)) {
    if (['cliente', 'cpf', 'beneficio', 'datas', 'agente'].includes(k)) continue
    if (v == null || v === '') continue
    if (typeof v === 'object') continue
    linhas.push(`- ${k}: ${String(v)}`)
  }
  return linhas.length > 1 ? linhas.join('\n') : ''
}

/**
 * Compacta histórico longo. Retorna mensagens prontas para a API + resumo opcional.
 */
export async function compactarHistoricoChat(opts: {
  messages: ChatMsg[]
  anthropic?: Anthropic
  userId?: string | null
  officeId?: string | null
}): Promise<{ messages: ChatMsg[]; resumiu: boolean; resumo?: string }> {
  const msgs = opts.messages.filter(
    (m) => (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim(),
  )

  if (msgs.length <= LIMITE_ANTES_RESUMO) {
    return { messages: msgs, resumiu: false }
  }

  const antigas = msgs.slice(0, -ULTIMAS_MANTER)
  const recentes = msgs.slice(-ULTIMAS_MANTER)
  const textoAntigas = antigas
    .map((m) => `${m.role === 'user' ? 'Us' : 'A'}: ${String(m.content).slice(0, 1500)}`)
    .join('\n')
    .slice(0, 24000)

  let resumo =
    '(Resumo das mensagens anteriores indisponível — continue com o contexto recente.)'

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (apiKey && antigas.length) {
    try {
      const anthropic = opts.anthropic || new Anthropic({ apiKey })
      const res = await anthropic.messages.create({
        model: MODELO_RAPIDO,
        max_tokens: 600,
        messages: [
          {
            role: 'user',
            content: `Resuma de forma objetiva (máx. 12 frases) a conversa jurídica abaixo, preservando: pedidos do advogado, decisões tomadas, IDs/nomes citados e pendências. Não invente.\n\n${textoAntigas}`,
          },
        ],
      })
      const text = res.content
        .filter((b) => b.type === 'text')
        .map((b) => ('text' in b ? b.text : ''))
        .join('')
        .trim()
      if (text) resumo = text
      const u = usageDeRespostaAnthropic(res.usage)
      void registrarIaUsage({
        userId: opts.userId ?? null,
        officeId: opts.officeId,
        acao: 'chat_resumo',
        modelo: MODELO_RAPIDO,
        ...u,
      })
    } catch (err) {
      console.warn('[chat-context] resumo falhou:', err)
    }
  }

  return {
    messages: [
      {
        role: 'user',
        content: `RESUMO DAS MENSAGENS ANTERIORES:\n${resumo}`,
      },
      {
        role: 'assistant',
        content: 'Entendido. Continuarei com base nesse resumo e nas mensagens recentes.',
      },
      ...recentes,
    ],
    resumiu: true,
    resumo,
  }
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
      const docs = Array.isArray(r.documentos) ? r.documentos : Array.isArray(r.docs) ? r.docs : null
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

  // Fallback: truncar JSON
  const json = JSON.stringify(result)
  if (json.length <= 4000) return result
  try {
    return JSON.parse(json.slice(0, 4000) + '…')
  } catch {
    return { truncated: true, preview: json.slice(0, 2000) }
  }
}
