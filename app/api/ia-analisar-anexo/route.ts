import Anthropic from '@anthropic-ai/sdk'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { prepararArquivoParaIa } from '@/lib/anexos/preparar-para-ia'
import { MODELO_AUX } from '@/lib/ia/modelos'
import { headersCacheEstendido, montarSystemComCache1h } from '@/lib/ia/cache'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import {
  formatarResumoParaContexto,
  resumirAnexoTexto,
  salvarResumoAnexo,
  type ResumoAnexoEstruturado,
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

const PROMPT = `Você analisa uma petição ou peça jurídica brasileira enviada pelo advogado (texto extraído de PDF/DOCX ou OCR de imagem).

Extraia APENAS o que estiver no documento. Não invente.

Responda APENAS com JSON válido (sem markdown):
{
  "tipoPeca": "petição inicial|réplica|recurso|contestação|outro|null",
  "beneficio": "ex.: salário-maternidade rural|BPC|aposentadoria rural|null",
  "partes": ["Nome (papel)"],
  "juizo": "juízo/vara/seção se houver, senão null",
  "dadosEncontrados": {
    "nome": "...",
    "cpf": "...",
    "data_nascimento": "AAAA-MM-DD se possível",
    "autor_municipio": "...",
    "autor_uf": "...",
    "nb": "...",
    "data_requerimento": "AAAA-MM-DD",
    "data_indeferimento": "AAAA-MM-DD",
    "nome_crianca": "...",
    "data_nascimento_crianca": "AAAA-MM-DD"
  },
  "faltandoOuErrado": ["o que parece faltar ou inconsistente"],
  "resumo": "até 6 frases objetivas"
}

Regras: português BR; omita chaves vazias em dadosEncontrados; faltandoOuErrado no máximo 8 itens.`

function parseJson(raw: string): Record<string, unknown> | null {
  const limpo = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')
  try {
    return JSON.parse(limpo) as Record<string, unknown>
  } catch {
    const m = limpo.match(/\{[\s\S]*\}/)
    if (!m) return null
    try {
      return JSON.parse(m[0]) as Record<string, unknown>
    } catch {
      return null
    }
  }
}

function mediaTypeImagem(file: File): 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' {
  if (file.type === 'image/png') return 'image/png'
  if (file.type === 'image/webp') return 'image/webp'
  if (file.type === 'image/gif') return 'image/gif'
  return 'image/jpeg'
}

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = ipDaRequisicao(req)
    if (!rateLimit(ip, 15, 60000)) {
      return Response.json({ error: 'Muitas requisições. Tente novamente em 1 minuto.' }, { status: 429 })
    }

    const { data: lawyerPlan } = await contexto.sessao.supabase
      .from('lawyers')
      .select('plan')
      .eq('id', contexto.sessao.user.id)
      .maybeSingle()
    const plan = String(lawyerPlan?.plan || 'trial')

    const ct = req.headers.get('content-type') || ''
    let texto = ''
    let nomeArquivo = 'anexo'
    let file: File | null = null
    let prep: Awaited<ReturnType<typeof prepararArquivoParaIa>> | null = null

    if (ct.includes('multipart/form-data')) {
      const fd = await req.formData()
      const f = fd.get('file')
      nomeArquivo = String(fd.get('nomeArquivo') || (f instanceof File ? f.name : 'anexo')).slice(0, 200)
      if (f instanceof File) {
        file = f
        const tamanhoOk = validarAnexosMensagem({
          plan,
          arquivos: [{ size: f.size, name: f.name }],
        })
        if (!tamanhoOk.ok) {
          return Response.json(
            { error: tamanhoOk.codigo, message: tamanhoOk.message },
            { status: 413 },
          )
        }
        prep = await prepararArquivoParaIa(f)
        texto = prep.texto
      } else {
        texto = String(fd.get('texto') || '')
      }
    } else {
      const body = await req.json()
      texto = String(body.texto || '').trim()
      nomeArquivo = String(body.nomeArquivo || 'anexo').slice(0, 200)
    }

    const cota = await checarEConsumirCota({
      userId: contexto.sessao.user.id,
      officeId: contexto.acesso.officeId,
      tipo: 'anexo',
      ip,
    })
    if (!cota.ok) return respostaCotaEsgotada(cota as CotaErro)

    const precisaVisao = prep?.precisaVisao === true

    if (!precisaVisao) {
      texto = String(texto || '').trim()
      if (!texto || texto.length < 40) {
        return Response.json(
          {
            error:
              'Texto do anexo insuficiente para análise. Envie PDF/DOCX com texto embutido ou cole o conteúdo.',
          },
          { status: 400 },
        )
      }
    } else if (!file) {
      return Response.json(
        { error: 'Para PDF escaneado ou imagem, envie o arquivo (multipart).' },
        { status: 400 },
      )
    }

    const trunc =
      texto.length > 40_000 ? `${texto.slice(0, 40_000)}\n\n[…truncado…]` : texto

    let result: Anthropic.Message

    if (precisaVisao && file) {
      const buf = Buffer.from(await file.arrayBuffer())
      const b64 = buf.toString('base64')
      const isPdf =
        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')

      const content: Anthropic.ContentBlockParam[] = isPdf
        ? [
            {
              type: 'document',
              source: { type: 'base64', media_type: 'application/pdf', data: b64 },
            },
            {
              type: 'text',
              text: `${PROMPT}\n\nARQUIVO: ${nomeArquivo}\n(PDF escaneado ou sem texto extraível — use visão.)`,
            },
          ]
        : [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: mediaTypeImagem(file),
                data: b64,
              },
            },
            {
              type: 'text',
              text: `${PROMPT}\n\nARQUIVO: ${nomeArquivo}`,
            },
          ]

      result = await anthropic.messages.create(
        {
          model: MODELO_AUX,
          max_tokens: LIMITES_CHAMADA.maxTokensAnalise,
          messages: [{ role: 'user', content }],
        },
        { headers: headersCacheEstendido() },
      )
    } else {
      result = await anthropic.messages.create(
        {
          model: MODELO_AUX,
          max_tokens: LIMITES_CHAMADA.maxTokensAnalise,
          system: montarSystemComCache1h({ cacheable: PROMPT }),
          messages: [
            {
              role: 'user',
              content: `ARQUIVO: ${nomeArquivo}\n\nTEXTO:\n${trunc}`,
            },
          ],
        },
        { headers: headersCacheEstendido() },
      )
    }

    const usage = usageDeRespostaAnthropic(result.usage)
    void registrarIaUsage({
      userId: contexto.sessao.user.id,
      officeId: contexto.acesso.officeId,
      acao: 'anexo',
      modelo: MODELO_AUX,
      ...usage,
      meta: {
        nomeArquivo,
        precisaVisao,
        paginasUsadas: prep?.paginasUsadas,
        chars: prep?.chars ?? texto.length,
      },
    })

    const raw = result.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('')

    const parsed = parseJson(raw)

    // PDF/texto grande: gera (ou reforça) resumo estruturado e persiste 1×.
    let resumoEstruturado: ResumoAnexoEstruturado | null = null
    let resumoParaContexto = ''
    if (!precisaVisao && texto.length > 8_000) {
      try {
        const r = await resumirAnexoTexto({
          texto,
          nomeArquivo,
          anthropic,
          userId: contexto.sessao.user.id,
          officeId: contexto.acesso.officeId,
        })
        resumoEstruturado = r.estruturado
        resumoParaContexto = formatarResumoParaContexto(
          nomeArquivo,
          r.estruturado,
          r.resumoTexto,
        )
      } catch (err) {
        console.warn('[ia-analisar-anexo] resumo estruturado falhou:', err)
      }
    } else if (parsed) {
      const dados =
        parsed.dadosEncontrados && typeof parsed.dadosEncontrados === 'object'
          ? (parsed.dadosEncontrados as Record<string, unknown>)
          : {}
      resumoEstruturado = {
        tipo_documento: parsed.tipoPeca != null ? String(parsed.tipoPeca) : null,
        nb: dados.nb != null ? String(dados.nb) : null,
        partes: Array.isArray(parsed.partes) ? parsed.partes.map(String) : null,
        indeferimento: null,
        datas: {
          nascimento: dados.data_nascimento != null ? String(dados.data_nascimento) : null,
          requerimento: dados.data_requerimento != null ? String(dados.data_requerimento) : null,
          indeferimento: dados.data_indeferimento != null ? String(dados.data_indeferimento) : null,
        },
        resumo: parsed.resumo != null ? String(parsed.resumo) : null,
      }
      resumoParaContexto = formatarResumoParaContexto(nomeArquivo, resumoEstruturado)
    }

    if (resumoEstruturado) {
      void salvarResumoAnexo({
        userId: contexto.sessao.user.id,
        officeId: contexto.acesso.officeId,
        nomeArquivo,
        mime: file?.type || null,
        estruturado: resumoEstruturado,
        resumoTexto:
          resumoParaContexto ||
          String(parsed?.resumo || raw).slice(0, 8000),
      })
    }

    if (!parsed) {
      return Response.json({
        tipoPeca: null,
        beneficio: null,
        partes: [],
        juizo: null,
        dadosEncontrados: {},
        faltandoOuErrado: ['Não foi possível estruturar a análise automaticamente'],
        resumo: raw.slice(0, 800),
        resumoEstruturado,
        resumoParaContexto,
        nomeArquivo,
        precisaVisao,
      })
    }

    return Response.json({
      tipoPeca: parsed.tipoPeca ?? null,
      beneficio: parsed.beneficio ?? null,
      partes: Array.isArray(parsed.partes) ? parsed.partes.map(String) : [],
      juizo: parsed.juizo ?? null,
      dadosEncontrados:
        parsed.dadosEncontrados && typeof parsed.dadosEncontrados === 'object'
          ? Object.fromEntries(
              Object.entries(parsed.dadosEncontrados as Record<string, unknown>).map(([k, v]) => [
                k,
                String(v ?? ''),
              ]),
            )
          : {},
      faltandoOuErrado: Array.isArray(parsed.faltandoOuErrado)
        ? parsed.faltandoOuErrado.map(String)
        : [],
      resumo: String(parsed.resumo || ''),
      resumoEstruturado,
      resumoParaContexto,
      nomeArquivo,
      precisaVisao,
      paginasUsadas: prep?.paginasUsadas,
    })
  } catch (e: unknown) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao analisar anexo' },
      { status: 500 },
    )
  }
}