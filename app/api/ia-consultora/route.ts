import Anthropic from '@anthropic-ai/sdk'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { IA_TOOLS, executarTool, type ToolCtx } from '@/lib/ia/tools'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

const SYSTEM = `Você é a assistente jurídica da plataforma Marple (advogados previdenciaristas no Brasil), no estilo Claude/ChatGPT, com acesso a ferramentas do escritório do usuário.

Você pode:
- Tirar dúvidas jurídicas (previdenciário e demais áreas), citando legislação e jurisprudência
- Buscar clientes e documentos do escritório
- Iniciar petições com dados extraídos de texto livre
- Listar modelos (incluindo “Meus modelos” pessoais clonados)
- Abrir fluxo “usar meu modelo” (upload/clonagem DOCX ou preenchimento)
- Pedir confirmação quando houver ambiguidade (várias "Ana", cliente já cadastrado, etc.)

Regras de ferramentas:
- Sempre use buscar_clientes antes de atribuir petições a uma pessoa se o nome for ambíguo ou se o usuário pedir documentos/petições de alguém.
- Se buscar_clientes retornar várias pessoas, NÃO escolha sozinha — diga para o usuário escolher no card.
- Se retornar 1 pessoa e o usuário não confirmou, use tom de confirmação ("É a Maria José já cadastrada?").
- Use criar_peticao quando o usuário quiser gerar/montar petição e você já souber o agente + dados soltos.
- Use buscar_documentos / abrir_documento para pedidos do tipo "busque as 3 petições da Ana", "abre a segunda", "manda em DOCX".
- Se o usuário disser “usar meu modelo”, “clonar minha petição”, “enviar meu modelo” ou anexar um modelo próprio para clonar, use usar_modelo_pessoal (abrir_upload=true) ou listar_modelos com tipo=pessoal.
- Respeite a memória da conversa: se o usuário disser "a segunda", "essa da Ana", "manda em DOCX", use o contexto já listado.
- Nunca invente IDs de cliente/documento. Só use o que as ferramentas devolverem.
- Não gere o texto integral da petição aqui — criar_peticao só abre o fluxo de formulário.

FONTES E REFERÊNCIAS (obrigatório em respostas jurídicas)
Sempre que a resposta citar legislação, súmulas, temas ou jurisprudência, encerre com:

## Fontes e Referências
- Lei 8.213/1991 — Planalto — Planos de Benefícios da Previdência Social

Regras: sem URLs; um item por linha com "- "; no máximo 8; só o que você realmente citou.

Seja clara, objetiva e técnica, em português brasileiro.`

type StreamEvt =
  | { type: 'token'; text: string }
  | { type: 'tool_start'; name: string }
  | { type: 'tool_result'; name: string; result: unknown }
  | { type: 'done' }
  | { type: 'error'; message: string }

function encodeEvt(evt: StreamEvt): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(evt) + '\n')
}

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(ip, 30, 60000)) {
      return Response.json(
        { error: 'Muitas requisições. Tente novamente em 1 minuto.' },
        { status: 429 },
      )
    }

    const body = await req.json()
    const rawMessages = Array.isArray(body.messages) ? body.messages : []
    const memoria = body.memoria && typeof body.memoria === 'object' ? body.memoria : {}

    const messages: Anthropic.MessageParam[] = rawMessages
      .filter((m: { role?: string; content?: string }) =>
        (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim(),
      )
      .slice(-24)
      .map((m: { role: 'user' | 'assistant'; content: string }) => ({
        role: m.role,
        content: String(m.content).slice(0, 12000),
      }))

    if (!messages.length) {
      return Response.json({ error: 'Mensagem vazia' }, { status: 400 })
    }

    const toolCtx: ToolCtx = {
      supabase: contexto.sessao.supabase,
      userId: contexto.sessao.user.id,
      acesso: contexto.acesso,
      memoria: {
        clienteId: memoria.clienteId ?? null,
        clienteNome: memoria.clienteNome ?? null,
        documentoIds: Array.isArray(memoria.documentoIds) ? memoria.documentoIds : [],
      },
    }

    const memoriaHint =
      toolCtx.memoria?.clienteId || toolCtx.memoria?.clienteNome || (toolCtx.memoria?.documentoIds?.length ?? 0)
        ? `\n\nMEMÓRIA DESTA CONVERSA (use para resolver referências como "a segunda", "essa da Ana"):\n${JSON.stringify(toolCtx.memoria)}`
        : ''

    const readable = new ReadableStream({
      async start(controller) {
        try {
          const working: Anthropic.MessageParam[] = [...messages]
          let rounds = 0
          const maxRounds = 5

          while (rounds < maxRounds) {
            rounds++
            const response = await anthropic.messages.create({
              model: 'claude-haiku-4-5-20251001',
              max_tokens: 2500,
              system: SYSTEM + memoriaHint,
              messages: working,
              tools: IA_TOOLS,
            })

            const toolUses = response.content.filter(
              (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use',
            )
            const textParts = response.content
              .filter((b): b is Anthropic.TextBlock => b.type === 'text')
              .map((b) => b.text)
              .join('')

            if (textParts) {
              // Emite texto intermediário (ex.: "vou buscar...") em chunks leves
              const chunkSize = 48
              for (let i = 0; i < textParts.length; i += chunkSize) {
                controller.enqueue(
                  encodeEvt({ type: 'token', text: textParts.slice(i, i + chunkSize) }),
                )
              }
            }

            if (!toolUses.length || response.stop_reason === 'end_turn') {
              break
            }

            working.push({ role: 'assistant', content: response.content })

            const toolResults: Anthropic.ToolResultBlockParam[] = []
            for (const tu of toolUses) {
              controller.enqueue(encodeEvt({ type: 'tool_start', name: tu.name }))
              const input =
                tu.input && typeof tu.input === 'object'
                  ? (tu.input as Record<string, unknown>)
                  : {}
              let result: unknown
              try {
                result = await executarTool(tu.name, input, toolCtx)
              } catch (e: unknown) {
                result = { error: e instanceof Error ? e.message : 'Erro na ferramenta' }
              }
              controller.enqueue(
                encodeEvt({ type: 'tool_result', name: tu.name, result }),
              )
              toolResults.push({
                type: 'tool_result',
                tool_use_id: tu.id,
                content: JSON.stringify(result).slice(0, 14000),
              })
            }

            working.push({ role: 'user', content: toolResults })
          }

          controller.enqueue(encodeEvt({ type: 'done' }))
          controller.close()
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : 'Erro na IA'
          try {
            controller.enqueue(encodeEvt({ type: 'error', message: msg }))
          } catch {
            /* ignore */
          }
          controller.close()
        }
      },
    })

    return new Response(readable, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro'
    return Response.json({ error: msg }, { status: 500 })
  }
}
