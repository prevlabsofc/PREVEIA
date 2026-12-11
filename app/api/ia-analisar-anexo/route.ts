import Anthropic from '@anthropic-ai/sdk'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'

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

async function extrairTextoArquivo(file: File): Promise<string> {
  const name = file.name.toLowerCase()
  const type = file.type || ''

  if (type.startsWith('text/') || name.endsWith('.txt') || name.endsWith('.md')) {
    return await file.text()
  }

  if (type === 'application/pdf' || name.endsWith('.pdf')) {
    const buf = Buffer.from(await file.arrayBuffer())
    const pdfParse = (await import('pdf-parse')).default
    const parsed = await pdfParse(buf)
    return String(parsed?.text || '')
  }

  // DOCX/imagem: tenta texto; se binário, devolve marcador
  if (name.endsWith('.docx') || type.includes('word') || type.includes('officedocument')) {
    const buf = Buffer.from(await file.arrayBuffer())
    // Extração tosca de XML interno (suficiente para MVP)
    const asLatin = buf.toString('utf8')
    const texts = Array.from(asLatin.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)).map((m) => m[1])
    if (texts.length) return texts.join(' ')
    return buf.toString('utf8').replace(/[^\x09\x0A\x0D\x20-\x7E\u00C0-\u024F]/g, ' ').slice(0, 20000)
  }

  if (type.startsWith('image/')) {
    return `[Imagem anexada: ${file.name}. Sem OCR neste fluxo — peça ao advogado para colar o texto ou usar Extração em Documentos.]`
  }

  return await file.text().catch(() => `[Arquivo ${file.name}]`)
}

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(ip, 15, 60000)) {
      return Response.json({ error: 'Muitas requisições. Tente novamente em 1 minuto.' }, { status: 429 })
    }

    const ct = req.headers.get('content-type') || ''
    let texto = ''
    let nomeArquivo = 'anexo'

    if (ct.includes('multipart/form-data')) {
      const fd = await req.formData()
      const file = fd.get('file')
      nomeArquivo = String(fd.get('nomeArquivo') || (file instanceof File ? file.name : 'anexo')).slice(0, 200)
      if (file instanceof File) {
        texto = await extrairTextoArquivo(file)
      } else {
        texto = String(fd.get('texto') || '')
      }
    } else {
      const body = await req.json()
      texto = String(body.texto || '').trim()
      nomeArquivo = String(body.nomeArquivo || 'anexo').slice(0, 200)
    }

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

    const trunc = texto.length > 40000 ? `${texto.slice(0, 40000)}\n\n[…truncado…]` : texto

    const result = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 2500,
      system: PROMPT,
      messages: [
        {
          role: 'user',
          content: `ARQUIVO: ${nomeArquivo}\n\nTEXTO:\n${trunc}`,
        },
      ],
    })

    const raw = result.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('')

    const parsed = parseJson(raw)
    if (!parsed) {
      return Response.json({
        tipoPeca: null,
        beneficio: null,
        partes: [],
        juizo: null,
        dadosEncontrados: {},
        faltandoOuErrado: ['Não foi possível estruturar a análise automaticamente'],
        resumo: raw.slice(0, 800),
        nomeArquivo,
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
      nomeArquivo,
    })
  } catch (e: unknown) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao analisar anexo' },
      { status: 500 },
    )
  }
}
