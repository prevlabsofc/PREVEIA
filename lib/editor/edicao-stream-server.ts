/**
 * Stream NDJSON de operações por parágrafo para edição ao vivo no chat.
 * Consome 1 mensagem de cota (não petição). Edição manual não passa por aqui.
 */

import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { MODELO_AUX } from '@/lib/ia/modelos'
import { headersCacheEstendido, montarSystemComCache1h } from '@/lib/ia/cache'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import {
  checarEConsumirCota,
  respostaCotaEsgotada,
  type CotaErro,
} from '@/lib/planos/cota'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'
import { LIMITES_CHAMADA } from '@/lib/planos/limites'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import {
  anotarRiscosOp,
  normalizarOpsDaIa,
  textoParaParagrafos,
  uidOp,
  type EdicaoStreamEvt,
  type ParagrafoOp,
} from '@/lib/editor/paragrafo-ops'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

const SYSTEM = `Você é o editor de documentos jurídicos da plataforma Preveia/Marple.

O advogado pede alterações. Você NÃO reescreve o documento inteiro.
Devolve APENAS operações por parágrafo, no JSON:

{
  "mensagem": "explicação curta",
  "ops": [
    { "op": "replace", "id": "p3", "texto": "novo texto do parágrafo", "titulo": "rótulo curto" },
    { "op": "insert_after", "id": "p3", "texto": "parágrafo novo após p3", "titulo": "..." },
    { "op": "remove", "id": "p7", "titulo": "..." }
  ]
}

Regras:
- "id" deve ser um dos ids listados (p0, p1, …).
- "op" só pode ser replace | insert_after | remove.
- Em replace/insert_after, "texto" é o conteúdo completo do parágrafo (sem \\n internos desnecessários).
- Prefira poucas ops (1–8). Não invente fatos.
- Se o pedido for vago, devolva ops: [] e explique em mensagem.
- Preserve marcadores <<<TAG>>> se existirem no parágrafo.
- Marque "clausula_juridica": true se alterar citação legal/súmula/tema.
- Marque "risco_formatacao": true se o parágrafo alvo parecer ter tabela/imagem.
- Responda SOMENTE JSON válido, sem markdown.`

function encodeEvt(evt: EdicaoStreamEvt): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(evt)}\n`)
}

export async function handleDocumentoEditarStream(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const ip = ipDaRequisicao(req)
    if (!rateLimit(ip, 20, 60000)) {
      return Response.json(
        { error: 'Muitas requisições. Tente novamente em 1 minuto.' },
        { status: 429 },
      )
    }

    const body = await req.json()
    const instrucao = String(body.instrucao || body.mensagem || '').trim()
    const textoDocumento = String(body.texto || body.textoDocumento || '')
    const documentId = body.documentId ? String(body.documentId) : null

    if (!instrucao) {
      return Response.json({ error: 'Instrução vazia' }, { status: 400 })
    }
    if (!textoDocumento.trim()) {
      return Response.json({ error: 'Documento sem texto' }, { status: 400 })
    }

    // Cota: edição pelo chat = 1 mensagem (não petição). Antes da IA.
    const userId = contexto.sessao.user.id
    const officeId = contexto.acesso.officeId
    const cota = await checarEConsumirCota({
      userId,
      officeId,
      tipo: 'mensagem',
      ip,
    })
    if (!cota.ok) {
      const err = cota as CotaErro
      return respostaCotaEsgotada(err, userId, {
        userId,
        officeId,
        supabase: tryCreateAdminClient(),
      })
    }

    const paragrafos = textoParaParagrafos(textoDocumento)
    const listaParaIa = paragrafos
      .map((p) => `[${p.id}]${p.complexo ? ' (COMPLEXO)' : ''} ${p.texto}`)
      .join('\n')
      .slice(0, 48000)

    const readable = new ReadableStream({
      async start(controller) {
        try {
          controller.enqueue(
            encodeEvt({ type: 'cota', usada: true }),
          )
          controller.enqueue(
            encodeEvt({ type: 'paragrafos', paragrafos }),
          )

          const userContent = `DOCUMENT_ID: ${documentId || '(local)'}

PARÁGRAFOS (id + texto):
${listaParaIa}

PEDIDO DO ADVOGADO:
${instrucao}`

          const result = await anthropic.messages.create(
            {
              model: MODELO_AUX,
              max_tokens: Math.min(LIMITES_CHAMADA.maxTokensTrecho * 2, 4096),
              system: montarSystemComCache1h({ cacheable: SYSTEM }),
              messages: [{ role: 'user', content: userContent }],
            },
            { headers: headersCacheEstendido() },
          )

          void registrarIaUsage({
            userId: contexto.sessao.user.id,
            officeId: contexto.acesso.officeId,
            acao: 'edicao_documento_chat',
            modelo: MODELO_AUX,
            ...usageDeRespostaAnthropic(result.usage),
          })

          const raw = result.content
            .filter((b) => b.type === 'text')
            .map((b) => ('text' in b ? b.text : ''))
            .join('')
            .trim()

          const parsed = parseRespostaOps(raw)
          if (parsed.mensagem) {
            controller.enqueue(
              encodeEvt({ type: 'mensagem', text: parsed.mensagem }),
            )
          }

          const ops = normalizarOpsDaIa(parsed.ops, paragrafos)
          for (let i = 0; i < ops.length; i++) {
            const op = anotarRiscosOp(ops[i]!, paragrafos)
            // Simula chegada incremental no stream (prévia ao vivo)
            controller.enqueue(encodeEvt({ type: 'op', op, index: i }))

            const opId = uidOp()
            if (op.riscoFormatacao) {
              controller.enqueue(
                encodeEvt({
                  type: 'confirmacao_necessaria',
                  kind: 'formatacao',
                  opId,
                  paragrafoId: op.id,
                  mensagem:
                    'Essa parte pode mudar a formatação (imagem, forma ou tabela). Confirma mesmo assim?',
                }),
              )
            } else if (op.clausulaJuridica) {
              controller.enqueue(
                encodeEvt({
                  type: 'confirmacao_necessaria',
                  kind: 'clausula',
                  opId,
                  paragrafoId: op.id,
                  mensagem:
                    'Esta alteração mexe em cláusula/citação jurídica. Confirme antes de aceitar (fluxo da base verificada).',
                }),
              )
            }

            // Pequeno yield para a UI pintar progressivamente
            await new Promise((r) => setTimeout(r, 40))
          }

          controller.enqueue(
            encodeEvt({
              type: 'done',
              resumo:
                ops.length > 0
                  ? `${ops.length} alteração(ões) proposta(s). Nada foi salvo — use Aceitar tudo ou revise trecho a trecho.`
                  : parsed.mensagem || 'Nenhuma alteração proposta.',
            }),
          )
          controller.close()
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : 'Erro na edição'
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
    const msg = e instanceof Error ? e.message : 'Erro na edição'
    return Response.json({ error: msg }, { status: 500 })
  }
}

function parseRespostaOps(raw: string): {
  mensagem: string
  ops: ParagrafoOp[]
} {
  const limpo = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  try {
    const obj = JSON.parse(limpo) as {
      mensagem?: string
      ops?: unknown
      alteracoes?: unknown
    }
    const opsRaw = obj.ops ?? obj.alteracoes ?? []
    // Compat: alteracoes {atual,proposto} → não entram sem id; normalizarOps filtra
    return {
      mensagem: String(obj.mensagem || '').trim(),
      ops: Array.isArray(opsRaw) ? (opsRaw as ParagrafoOp[]) : [],
    }
  } catch {
    return {
      mensagem: limpo || 'Não foi possível interpretar a resposta da IA.',
      ops: [],
    }
  }
}
