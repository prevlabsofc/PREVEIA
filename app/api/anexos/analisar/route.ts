import Anthropic from '@anthropic-ai/sdk'
import { extrairConteudoArquivo } from '@/lib/anexos/extrair-conteudo'
import { prepararArquivoParaIa } from '@/lib/anexos/preparar-para-ia'
import { parseListaTextoLivre, parsePlanilhaTexto } from '@/lib/clientes-import/parse'
import { aplicarMapeamento } from '@/lib/clientes-import/parse'
import { validarLinhasImport } from '@/lib/clientes-import/validate'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { MODELO_AUX } from '@/lib/ia/modelos'
import { headersCacheEstendido, montarSystemComCache1h } from '@/lib/ia/cache'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import {
  formatarResumoParaContexto,
  resumirAnexoTexto,
  salvarResumoAnexo,
} from '@/lib/ia/resumo-anexo'
import {
  checarEConsumirCota,
  respostaCotaEsgotada,
  type CotaErro,
} from '@/lib/planos/cota'
import {
  ipDaRequisicao,
  validarAnexosMensagem,
} from '@/lib/planos/anti-abuso'
import { LIMITES_CHAMADA } from '@/lib/planos/limites'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

/**
 * Analisa anexo(s): extrai texto/tabela, visão só se escaneado/imagem,
 * detecta lista de clientes quando aplicável.
 */
export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = ipDaRequisicao(req)
    if (!rateLimit(ip, 20, 60_000)) {
      return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
    }

    const ct = req.headers.get('content-type') || ''
    if (!ct.includes('multipart/form-data')) {
      return Response.json({ error: 'Envie multipart/form-data com file.' }, { status: 400 })
    }

    const fd = await req.formData()
    const file = fd.get('file')
    const pergunta = String(fd.get('pergunta') || '').trim()
    if (!(file instanceof File)) {
      return Response.json({ error: 'Arquivo obrigatório.' }, { status: 400 })
    }

    const { data: lawyerPlan } = await contexto.sessao.supabase
      .from('lawyers')
      .select('plan')
      .eq('id', contexto.sessao.user.id)
      .maybeSingle()
    const plan = String(lawyerPlan?.plan || 'trial')
    const tamanhoOk = validarAnexosMensagem({
      plan,
      arquivos: [{ size: file.size, name: file.name }],
    })
    if (!tamanhoOk.ok) {
      return Response.json(
        { error: tamanhoOk.codigo, message: tamanhoOk.message },
        { status: 413 },
      )
    }

    const cota = await checarEConsumirCota({
      userId: contexto.sessao.user.id,
      officeId: contexto.acesso.officeId,
      tipo: 'anexo',
      ip,
    })
    if (!cota.ok) return respostaCotaEsgotada(cota as CotaErro)

    const extraido = await extrairConteudoArquivo(file)
    let clientesDetectados: ReturnType<typeof validarLinhasImport> | null = null
    let headers: string[] = []
    let mapping: Record<string, string> = {}

    if (
      extraido.pareceListaClientes ||
      extraido.kind === 'csv' ||
      extraido.kind === 'xlsx' ||
      extraido.kind === 'xls'
    ) {
      try {
        if (extraido.kind === 'csv' || extraido.kind === 'xlsx' || extraido.kind === 'xls') {
          const parsed = parsePlanilhaTexto(extraido.texto)
          headers = parsed.headers
          mapping = parsed.mapping
          clientesDetectados = validarLinhasImport(
            aplicarMapeamento(parsed.headers, parsed.rows, parsed.mapping),
          )
        } else {
          const livres = parseListaTextoLivre(extraido.texto)
          if (livres.length >= 2) clientesDetectados = validarLinhasImport(livres)
        }
      } catch {
        clientesDetectados = null
      }
    }

    let resumoIa = ''
    const paraIa = await prepararArquivoParaIa(file)

    if (paraIa.precisaVisao && paraIa.kind === 'image') {
      const buf = Buffer.from(await file.arrayBuffer())
      const b64 = buf.toString('base64')
      const media =
        file.type === 'image/png'
          ? 'image/png'
          : file.type === 'image/webp'
            ? 'image/webp'
            : 'image/jpeg'
      const msg = await anthropic.messages.create(
        {
          model: MODELO_AUX,
          max_tokens: LIMITES_CHAMADA.maxTokensAnalise,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image',
                  source: { type: 'base64', media_type: media as 'image/jpeg', data: b64 },
                },
                {
                  type: 'text',
                  text:
                    pergunta ||
                    'Descreva o conteúdo deste documento/imagem jurídico ou lista de pessoas. Se houver lista de clientes (nome, CPF etc.), extraia em texto estruturado.',
                },
              ],
            },
          ],
        },
        { headers: headersCacheEstendido() },
      )
      resumoIa = msg.content
        .filter((b) => b.type === 'text')
        .map((b) => (b.type === 'text' ? b.text : ''))
        .join('\n')
      void registrarIaUsage({
        userId: contexto.sessao.user.id,
        officeId: contexto.acesso.officeId,
        acao: 'anexo',
        modelo: MODELO_AUX,
        ...usageDeRespostaAnthropic(msg.usage),
        meta: { modo: 'visao', kind: 'image' },
      })
      if (!clientesDetectados?.length) {
        const livres = parseListaTextoLivre(resumoIa)
        if (livres.length >= 2) clientesDetectados = validarLinhasImport(livres)
      }
    } else if (paraIa.precisaVisao && paraIa.kind === 'pdf') {
      const buf = Buffer.from(await file.arrayBuffer())
      const msg = await anthropic.messages.create(
        {
          model: MODELO_AUX,
          max_tokens: LIMITES_CHAMADA.maxTokensAnalise,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'document',
                  source: {
                    type: 'base64',
                    media_type: 'application/pdf',
                    data: buf.toString('base64'),
                  },
                },
                {
                  type: 'text',
                  text:
                    pergunta ||
                    'Extraia o conteúdo relevante deste PDF escaneado (campos INSS, partes, datas).',
                },
              ],
            },
          ],
        },
        { headers: headersCacheEstendido() },
      )
      resumoIa = msg.content
        .filter((b) => b.type === 'text')
        .map((b) => (b.type === 'text' ? b.text : ''))
        .join('\n')
      void registrarIaUsage({
        userId: contexto.sessao.user.id,
        officeId: contexto.acesso.officeId,
        acao: 'anexo',
        modelo: MODELO_AUX,
        ...usageDeRespostaAnthropic(msg.usage),
        meta: { modo: 'visao', kind: 'pdf' },
      })
    } else if (paraIa.texto && pergunta) {
      const msg = await anthropic.messages.create(
        {
          model: MODELO_AUX,
          max_tokens: LIMITES_CHAMADA.maxTokensAnalise,
          system: montarSystemComCache1h({
            cacheable:
              'Responda em português BR, de forma objetiva, com base só no conteúdo enviado.',
          }),
          messages: [
            {
              role: 'user',
              content: `${pergunta}\n\n--- Conteúdo do arquivo ${file.name} ---\n${paraIa.texto.slice(0, 40000)}`,
            },
          ],
        },
        { headers: headersCacheEstendido() },
      )
      resumoIa = msg.content
        .filter((b) => b.type === 'text')
        .map((b) => (b.type === 'text' ? b.text : ''))
        .join('\n')
      void registrarIaUsage({
        userId: contexto.sessao.user.id,
        officeId: contexto.acesso.officeId,
        acao: 'anexo',
        modelo: MODELO_AUX,
        ...usageDeRespostaAnthropic(msg.usage),
        meta: { modo: 'texto', paginas: paraIa.paginasEstimadas },
      })
    } else {
      resumoIa = (paraIa.texto || extraido.texto).slice(0, 8000)
    }

    let resumoEstruturado = null
    let resumoParaContexto = ''
    const textoBase = paraIa.texto || extraido.texto || resumoIa
    if (textoBase && textoBase.length > 200 && !paraIa.precisaVisao) {
      try {
        const r = await resumirAnexoTexto({
          texto: textoBase,
          nomeArquivo: file.name,
          anthropic,
          userId: contexto.sessao.user.id,
          officeId: contexto.acesso.officeId,
        })
        resumoEstruturado = r.estruturado
        resumoParaContexto = formatarResumoParaContexto(
          file.name,
          r.estruturado,
          r.resumoTexto,
        )
        void salvarResumoAnexo({
          userId: contexto.sessao.user.id,
          officeId: contexto.acesso.officeId,
          nomeArquivo: file.name,
          mime: file.type,
          estruturado: r.estruturado,
          resumoTexto: r.resumoTexto,
        })
        if (!pergunta) resumoIa = r.resumoTexto || resumoIa
      } catch (err) {
        console.warn('[anexos/analisar] resumo estruturado falhou:', err)
      }
    }

    return Response.json({
      kind: extraido.kind,
      nomeArquivo: file.name,
      // Texto completo truncado só para debug; preferir resumoParaContexto no chat/petição.
      texto: (paraIa.texto || extraido.texto).slice(0, 60_000),
      resumo: resumoIa,
      resumoEstruturado,
      resumoParaContexto,
      pareceListaClientes: Boolean(clientesDetectados && clientesDetectados.length >= 1),
      clientesCount: clientesDetectados?.length || 0,
      headers,
      mapping,
      precisaVisao: paraIa.precisaVisao,
    })
  } catch (e: unknown) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao analisar anexo' },
      { status: 500 },
    )
  }
}
