import Anthropic from '@anthropic-ai/sdk'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { IA_TOOLS, executarTool, type ToolCtx } from '@/lib/ia/tools'
import { MODELO_RAPIDO } from '@/lib/ia/models'
import { headersCacheEstendido, montarSystemComCache1h } from '@/lib/ia/cache'
import {
  blocoDadosCasoFixos,
  compactarHistoricoChat,
  enxugarToolResult,
  type ChatMsg,
  type DadosCasoFixos,
} from '@/lib/ia/chat-context'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import {
  checarEConsumirCota,
  respostaCotaEsgotada,
  type CotaErro,
} from '@/lib/planos/cota'
import {
  checarRateMensagensUsuario,
  ipDaRequisicao,
} from '@/lib/planos/anti-abuso'
import { LIMITES_CHAMADA } from '@/lib/planos/limites'
import { obterPerfilAdvogado } from '@/lib/perfil/obterPerfilAdvogado'
import { createAdminClient } from '@/lib/supabase/admin'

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

    const ip = ipDaRequisicao(req)
    if (!rateLimit(ip, 30, 60000)) {
      return Response.json(
        { error: 'Muitas requisições. Tente novamente em 1 minuto.' },
        { status: 429 },
      )
    }

    const userId = contexto.sessao.user.id
    const headerOffice = (req.headers.get('x-office-id') || '').trim() || null

    // Garante perfil mínimo; perguntas gerais NÃO exigem OAB/endereço completos.
    let officeId = contexto.acesso.officeId
    try {
      const admin = createAdminClient()
      const perfil = await obterPerfilAdvogado(userId, {
        supabase: admin,
        officeIdPreferido: headerOffice || officeId,
        email: contexto.sessao.user.email,
        name:
          (contexto.sessao.user.user_metadata?.full_name as string) ||
          (contexto.sessao.user.user_metadata?.name as string) ||
          contexto.acesso.nome,
      })
      officeId = perfil.officeId
    } catch (e) {
      const err = e as Error & { codigo?: string }
      console.error(
        '[ia-consultora] perfil:',
        err.codigo || err.message,
      )
      // Segue para checagem de cota (também tenta obterPerfil); resposta amigável se falhar.
    }

    const rate = await checarRateMensagensUsuario(userId)
    if (!rate.ok) {
      return Response.json(
        {
          error: 'rate_mensagens',
          codigo: rate.codigo,
          message: rate.message,
          limite: rate.limite,
          usado: rate.usado,
          liberaEm: rate.liberaEm,
          liberaEmHora: rate.liberaEmHora,
        },
        { status: 429 },
      )
    }

    const cota = await checarEConsumirCota({
      userId,
      officeId,
      tipo: 'mensagem',
      ip,
    })
    if (!cota.ok) {
      const err = cota as CotaErro
      if (
        err.codigo === 'cota_indisponivel' ||
        err.codigo === 'config_ausente' ||
        /perfil/i.test(err.message)
      ) {
        return Response.json(
          {
            error: 'perfil_indisponivel',
            codigo: 'perfil_indisponivel',
            message:
              'Não foi possível processar sua mensagem agora. Complete seu perfil e tente novamente.',
            completarPerfilHref: '/configuracoes?tab=pessoal',
          },
          { status: 503 },
        )
      }
      return respostaCotaEsgotada(err)
    }

    const body = await req.json()
    const rawMessages = Array.isArray(body.messages) ? body.messages : []
    const memoria = body.memoria && typeof body.memoria === 'object' ? body.memoria : {}
    const dadosCaso = (body.dadosCaso && typeof body.dadosCaso === 'object'
      ? body.dadosCaso
      : {}) as DadosCasoFixos

    const chatInput: ChatMsg[] = rawMessages
      .filter((m: { role?: string; content?: string }) =>
        (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim(),
      )
      .map((m: { role: 'user' | 'assistant'; content: string }) => ({
        role: m.role,
        content: String(m.content).slice(0, 12000),
      }))

    if (!chatInput.length) {
      return Response.json({ error: 'Mensagem vazia' }, { status: 400 })
    }

    const { messages: compacted } = await compactarHistoricoChat({
      messages: chatInput,
      anthropic,
      userId,
      officeId,
    })

    const messages: Anthropic.MessageParam[] = compacted.map((m) => ({
      role: m.role,
      content: m.content,
    }))

    const toolCtx: ToolCtx = {
      supabase: contexto.sessao.supabase,
      userId,
      acesso: contexto.acesso,
      memoria: {
        clienteId: memoria.clienteId ?? null,
        clienteNome: memoria.clienteNome ?? null,
        documentoIds: Array.isArray(memoria.documentoIds) ? memoria.documentoIds : [],
      },
    }

    const casoFixo = blocoDadosCasoFixos({
      cliente: dadosCaso.cliente || memoria.clienteNome,
      cpf: dadosCaso.cpf,
      beneficio: dadosCaso.beneficio,
      datas: dadosCaso.datas,
      agente: dadosCaso.agente,
      ...dadosCaso,
    })

    const memoriaHint = [
      toolCtx.memoria?.clienteId || toolCtx.memoria?.clienteNome || (toolCtx.memoria?.documentoIds?.length ?? 0)
        ? `MEMÓRIA DESTA CONVERSA (use para resolver referências como "a segunda", "essa da Ana"):\n${JSON.stringify(toolCtx.memoria)}`
        : '',
      casoFixo,
    ]
      .filter(Boolean)
      .join('\n\n')

    const systemBlocks = montarSystemComCache1h({
      cacheable: SYSTEM,
      dynamic: memoriaHint,
    })

    const readable = new ReadableStream({
      async start(controller) {
        try {
          const working: Anthropic.MessageParam[] = [...messages]
          let rounds = 0
          const maxRounds = 5
          let totalIn = 0
          let totalOut = 0
          let cacheW = 0
          let cacheR = 0

          while (rounds < maxRounds) {
            rounds++
            const response = await anthropic.messages.create(
              {
                model: MODELO_RAPIDO,
                max_tokens: LIMITES_CHAMADA.maxTokensMensagemChat,
                system: systemBlocks,
                messages: working,
                tools: IA_TOOLS,
              },
              { headers: headersCacheEstendido() },
            )

            const u = usageDeRespostaAnthropic(response.usage)
            totalIn += u.inputTokens
            totalOut += u.outputTokens
            cacheW += u.cacheCreationTokens
            cacheR += u.cacheReadTokens

            const toolUses = response.content.filter(
              (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use',
            )
            const textParts = response.content
              .filter((b): b is Anthropic.TextBlock => b.type === 'text')
              .map((b) => b.text)
              .join('')

            if (textParts) {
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
              const enxuto = enxugarToolResult(tu.name, result)
              controller.enqueue(
                encodeEvt({ type: 'tool_result', name: tu.name, result: enxuto }),
              )
              toolResults.push({
                type: 'tool_result',
                tool_use_id: tu.id,
                content: JSON.stringify(enxuto).slice(0, 8000),
              })
            }

            working.push({ role: 'user', content: toolResults })
          }

          void registrarIaUsage({
            userId,
            officeId,
            acao: 'chat',
            modelo: MODELO_RAPIDO,
            inputTokens: totalIn,
            outputTokens: totalOut,
            cacheCreationTokens: cacheW,
            cacheReadTokens: cacheR,
          })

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
