/**
 * POST — revisa o texto do modelo (pré-salvar ou Meus modelos) com IA.
 * NÃO aplica correções: só devolve achados para o advogado aprovar.
 */

import Anthropic from '@anthropic-ai/sdk'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { MODELO_RAPIDO } from '@/lib/ia/models'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import {
  checarEConsumirCota,
  respostaCotaEsgotada,
  type CotaErro,
} from '@/lib/planos/cota'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'
import { LIMITES_CHAMADA } from '@/lib/planos/limites'
import { obterModeloPessoal } from '@/lib/modelos-pessoais/repositorio'
import {
  PROMPT_REVISAO_MODELO,
  parseRespostaRevisaoModelo,
} from '@/lib/modelos-pessoais/revisao-prompt'
import { persistirRevisaoModelo } from '@/lib/modelos-pessoais/revisao-repositorio'
import type { OrigemRevisaoModelo } from '@/lib/modelos-pessoais/revisao-tipos'
import { MSG_REVISAO_SEM_PROBLEMAS } from '@/lib/modelos-pessoais/revisao-tipos'
import { enfileirarAchadosDeRevisao } from '@/lib/modelos-correcao/enfileirar-de-revisao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = ipDaRequisicao(req)
    if (!rateLimit(`mp-revisar:${ip}`, 15, 60_000)) {
      return Response.json({ error: 'Muitas requisições. Tente novamente em 1 minuto.' }, { status: 429 })
    }

    const { sessao, acesso } = contexto
    const { supabase, user } = sessao

    const body = (await req.json()) as {
      texto?: string
      modeloId?: string
      nome?: string
      origem?: OrigemRevisaoModelo
      persistir?: boolean
      /** Se true (padrão), achados jurídicos do MODELO vão para a fila de aprovação. */
      enfileirarFila?: boolean
      padraoId?: string
      padraoNome?: string
      lawyerTemplateId?: string
      lawyerTemplateNome?: string
    }

    let texto = String(body.texto || '').trim()
    let modeloId = body.modeloId || null
    let modeloMeta: {
      id: string
      nome?: string | null
      office_id?: string | null
      visibilidade?: string | null
    } | null = null

    if ((!texto || texto.length < 40) && modeloId) {
      const { data: modelo, error } = await obterModeloPessoal(supabase, modeloId)
      if (error || !modelo) {
        return Response.json({ error: error || 'Modelo não encontrado' }, { status: 404 })
      }
      texto = String(modelo.preview_clone || modelo.conteudo || modelo.preview_original || '').trim()
      modeloId = modelo.id
      modeloMeta = {
        id: modelo.id,
        nome: modelo.nome,
        office_id: modelo.office_id,
        visibilidade: modelo.visibilidade,
      }
    } else if (modeloId) {
      const { data: modelo } = await obterModeloPessoal(supabase, modeloId)
      if (modelo) {
        modeloMeta = {
          id: modelo.id,
          nome: modelo.nome || body.nome,
          office_id: modelo.office_id,
          visibilidade: modelo.visibilidade,
        }
      }
    }

    if (!texto || texto.length < 40) {
      return Response.json(
        { error: 'Texto do modelo insuficiente para revisão (mín. ~40 caracteres).' },
        { status: 400 },
      )
    }

    const cota = await checarEConsumirCota({
      userId: user.id,
      officeId: acesso.officeId,
      tipo: 'mensagem',
      ip,
    })
    if (!cota.ok) return respostaCotaEsgotada(cota as CotaErro)

    const origem: OrigemRevisaoModelo =
      body.origem === 'meus_modelos' || body.origem === 'reabrir' ? body.origem : 'upload'

    const nomeCtx = body.nome ? `Nome do modelo: ${body.nome}\n\n` : ''
    const response = await anthropic.messages.create({
      model: MODELO_RAPIDO,
      max_tokens: LIMITES_CHAMADA.maxTokensAnalise,
      messages: [
        {
          role: 'user',
          content: `${PROMPT_REVISAO_MODELO}\n\n${nomeCtx}--- TEXTO DO MODELO ---\n${texto.slice(0, 55_000)}`,
        },
      ],
    })

    const content = response.content[0]
    if (!content || content.type !== 'text') {
      return Response.json({ error: 'Resposta inválida da IA.' }, { status: 502 })
    }

    const usage = usageDeRespostaAnthropic(response.usage)
    void registrarIaUsage({
      userId: user.id,
      officeId: acesso.officeId,
      acao: 'revisao_modelo',
      modelo: MODELO_RAPIDO,
      ...usage,
      meta: { modeloId, origem },
    })

    const resultado = parseRespostaRevisaoModelo(content.text)

    let revisaoId: string | null = null
    let itens = resultado.itens

    if (body.persistir !== false) {
      const persisted = await persistirRevisaoModelo(supabase, {
        lawyerId: user.id,
        modeloId,
        origem,
        textoAnalisado: texto,
        resultado,
      })
      revisaoId = persisted.revisaoId
      if (persisted.itens.length) itens = persisted.itens
    }

    // Fila formal: erros do MODELO (com fonte) — nunca altera o modelo sozinha.
    let filaEnfileiradas = 0
    if (body.enfileirarFila !== false && itens.length > 0) {
      const { enfileiradas } = await enfileirarAchadosDeRevisao(supabase, itens, {
        lawyerId: user.id,
        officeId: acesso.officeId,
        revisaoId,
        modeloPessoal: modeloMeta,
        padraoId: body.padraoId || null,
        padraoNome: body.padraoNome || null,
        lawyerTemplateId: body.lawyerTemplateId || null,
        lawyerTemplateNome: body.lawyerTemplateNome || null,
        origem: 'revisao',
      })
      filaEnfileiradas = enfileiradas.length
    }

    return Response.json({
      revisaoId,
      itens,
      semProblemas: resultado.semProblemas,
      mensagemVazia: resultado.semProblemas ? MSG_REVISAO_SEM_PROBLEMAS : null,
      filaEnfileiradas,
    })
  } catch (e: unknown) {
    console.error('[modelos-pessoais/revisar]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao revisar modelo' },
      { status: 500 },
    )
  }
}
