import Anthropic from '@anthropic-ai/sdk'
import { supabaseAdmin } from '@/lib/supabase/admin'

import { rateLimit } from '@/lib/rateLimit'
import { carregarMembrosEscritorio } from '@/lib/equipe'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  EXTRACAO_PDF_AGENT_TYPE,
  EXTRACAO_PDF_MAX_BYTES,
  EXTRACAO_PDF_MAX_PAGINAS,
  normalizarExtracao,
  type ExtracaoDocumentoPdf,
} from '@/lib/extracao-documento-pdf'
import { prepararPdfBufferParaIa } from '@/lib/anexos/preparar-para-ia'
import { MODELO_AUX } from '@/lib/ia/modelos'
import { headersCacheEstendido, montarSystemComCache1h } from '@/lib/ia/cache'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import {
  checarEConsumirCota,
  respostaCotaEsgotada,
  type CotaErro,
} from '@/lib/planos/cota'
import {
  ipDaRequisicao,
  validarPdfPaginasETamanho,
} from '@/lib/planos/anti-abuso'
import { LIMITES_CHAMADA, limitesDoPlano } from '@/lib/planos/limites'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
/** Pro/Enterprise: até 300s. Hobby: 60s — PDFs longos podem estourar no plano gratuito. */
export const maxDuration = 300

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const PROMPT = `Você analisa um documento jurídico brasileiro em PDF (sentença, acórdão, petição, decisão administrativa ou similar).

Extraia APENAS informações presentes no documento. Não invente dados.

Responda APENAS com JSON válido (sem markdown), neste formato exato:
{
  "partes": [{"nome":"...","papel":"autor|réu|apelante|apelado|recorrente|recorrido|impetrante|impetrado|terceiro|outro"}],
  "numero_processo": "número CNJ ou administrativo, ou null",
  "teses": ["tese jurídica 1", "tese 2"],
  "decisao": "dispositivo / resultado da decisão, ou null se for só petição",
  "datas": {
    "distribuicao": "DD/MM/AAAA ou null",
    "julgamento": "DD/MM/AAAA ou null",
    "publicacao": "DD/MM/AAAA ou null",
    "outras": [{"rotulo":"...","data":"DD/MM/AAAA"}]
  },
  "resumo": "resumo objetivo em até 8 frases do que o documento trata e decide/pede"
}

Regras:
- Português brasileiro.
- teses: no máximo 8 itens, objetivos.
- Se um campo não existir, use null ou lista vazia.
- Foque nas partes processuais, número do processo, pedidos/teses e dispositivo.`

function extrairJsonBruto(texto: string): unknown | null {
  const limpo = texto.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')
  try {
    return JSON.parse(limpo)
  } catch { /* fallthrough */ }
  const m = limpo.match(/\{[\s\S]*\}/)
  if (!m) return null
  try {
    return JSON.parse(m[0].replace(/[\x00-\x1F\x7F]/g, ' '))
  } catch {
    return null
  }
}

function storagePathFromPublicUrl(url: string): string | null {
  // Aceita URL pública legada e signed/authenticated (bucket agora privado).
  const markers = [
    '/storage/v1/object/public/provas/',
    '/storage/v1/object/sign/provas/',
    '/storage/v1/object/authenticated/provas/',
  ]
  for (const marker of markers) {
    const idx = url.indexOf(marker)
    if (idx === -1) continue
    const rest = url.slice(idx + marker.length)
    const pathOnly = rest.split('?')[0] || ''
    if (!pathOnly) return null
    return decodeURIComponent(pathOnly)
  }
  return null
}

async function baixarPdfBytes(opts: {
  fileUrl?: string | null
  storagePath?: string | null
}): Promise<{ bytes: Buffer } | { error: string; status: number }> {
  let path = opts.storagePath?.trim() || null
  if (!path && opts.fileUrl) path = storagePathFromPublicUrl(opts.fileUrl)
  if (!path) {
    return { error: 'Caminho do PDF no armazenamento não encontrado. Reenvie o arquivo.', status: 400 }
  }
  const { data, error } = await supabaseAdmin.storage.from('provas').download(path)
  if (error || !data) {
    return { error: 'Não foi possível baixar o PDF do armazenamento.', status: 502 }
  }
  const bytes = Buffer.from(await data.arrayBuffer())
  return { bytes }
}

async function contarPaginas(buf: Buffer): Promise<number | null> {
  try {
    const pdfParse = (await import('pdf-parse')).default
    const parsed = await pdfParse(buf)
    return typeof parsed.numpages === 'number' ? parsed.numpages : null
  } catch {
    return null
  }
}

async function extrairDeRespostaTexto(text: string): Promise<ExtracaoDocumentoPdf> {
  const bruto = extrairJsonBruto(text)
  const normalizado = normalizarExtracao(bruto)
  if (!normalizado) {
    throw new Error('A IA não retornou um JSON estruturado válido.')
  }
  return normalizado
}

async function chamarClaudeTexto(
  textoDocumento: string,
  userId: string,
): Promise<ExtracaoDocumentoPdf> {
  const response = await anthropic.messages.create(
    {
      model: MODELO_AUX,
      max_tokens: LIMITES_CHAMADA.maxTokensAnalise,
      system: montarSystemComCache1h({ cacheable: PROMPT }),
      messages: [
        {
          role: 'user',
          content: `--- TEXTO EXTRAÍDO DO PDF ---\n${textoDocumento.slice(0, 45_000)}`,
        },
      ],
    },
    { headers: headersCacheEstendido() },
  )
  const content = response.content[0]
  if (content.type !== 'text') {
    throw new Error('Resposta inválida da IA.')
  }
  const usage = usageDeRespostaAnthropic(response.usage)
  void registrarIaUsage({
    userId,
    acao: 'extracao_pdf',
    modelo: MODELO_AUX,
    ...usage,
    meta: { modo: 'texto' },
  })
  return extrairDeRespostaTexto(content.text)
}

async function chamarClaudeVisao(
  base64: string,
  userId: string,
): Promise<ExtracaoDocumentoPdf> {
  const response = await anthropic.messages.create(
    {
      model: MODELO_AUX,
      max_tokens: LIMITES_CHAMADA.maxTokensAnalise,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'document',
              source: { type: 'base64', media_type: 'application/pdf', data: base64 },
            },
            { type: 'text', text: PROMPT },
          ],
        },
      ],
    },
    { headers: headersCacheEstendido() },
  )

  const content = response.content[0]
  if (content.type !== 'text') {
    throw new Error('Resposta inválida da IA.')
  }
  const usage = usageDeRespostaAnthropic(response.usage)
  void registrarIaUsage({
    userId,
    acao: 'extracao_pdf',
    modelo: MODELO_AUX,
    ...usage,
    meta: { modo: 'visao_pdf' },
  })
  return extrairDeRespostaTexto(content.text)
}

/**
 * Extrai dados de PDF jurídico já armazenado no Storage (ou aceita document_id).
 * Fluxo preferido: upload client → Storage → POST { document_id } — evita limite
 * de body ~4,5 MB da Vercel no Hobby.
 */
export async function POST(req: Request) {
  try {
    const ip = ipDaRequisicao(req)
    if (!rateLimit(ip, 8, 60000)) {
      return Response.json(
        { error: 'Muitas requisições. Aguarde um minuto e tente novamente.' },
        { status: 429 }
      )
    }

    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'Sessão expirada. Faça login novamente.' }, { status: 401 })
    }
    const { sessao, acesso } = contexto
    const userId = sessao.user.id

    if (!process.env.ANTHROPIC_API_KEY) {
      return Response.json({ error: 'API de IA não configurada.' }, { status: 503 })
    }

    const body = await req.json().catch(() => ({}))
    const documentId = typeof body?.document_id === 'string' ? body.document_id.trim() : ''
    if (!documentId || !UUID.test(documentId)) {
      return Response.json(
        { error: 'Informe um document_id válido. Faça o upload do PDF antes da extração.' },
        { status: 400 }
      )
    }

    const membros = await carregarMembrosEscritorio(supabaseAdmin, userId)
    const idsEscritorio = membros.map((m) => m.id)
    if (!idsEscritorio.includes(userId)) idsEscritorio.push(userId)

    const { data: doc, error: docErr } = await supabaseAdmin
      .from('documents')
      .select('id, lawyer_id, client_id, agent_type, title, form_data')
      .eq('id', documentId)
      .maybeSingle()

    if (docErr || !doc) {
      return Response.json({ error: 'Documento não encontrado.' }, { status: 404 })
    }
    if (!idsEscritorio.includes(doc.lawyer_id as string)) {
      return Response.json({ error: 'Sem permissão para este documento.' }, { status: 403 })
    }
    if (!acesso.acessoTotal && !acesso.legado && doc.lawyer_id !== userId) {
      return Response.json({ error: 'Sem permissão para extrair este documento.' }, { status: 403 })
    }

    const formData = (doc.form_data && typeof doc.form_data === 'object'
      ? doc.form_data
      : {}) as Record<string, unknown>
    const storagePathBody = typeof body?.storage_path === 'string' ? body.storage_path.trim() : ''
    const storagePathRaw =
      storagePathBody ||
      (typeof formData.storage_path === 'string' ? formData.storage_path : null)
    const fileUrlForm =
      typeof formData.file_url === 'string' ? formData.file_url : null

    // Path: offices/<office_id>/... (novo) ou <lawyer_id>/... (legado).
    let storagePath: string | null = storagePathRaw
    if (storagePath) {
      const parts = storagePath.split('/')
      const legadoOk = idsEscritorio.includes(parts[0] || '')
      let officePathOk = false
      if (parts[0] === 'offices' && parts[1]) {
        const officeSeg = parts[1]
        const officeUuidOk =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(officeSeg)
        if (officeUuidOk) {
          const { data: donoDoc } = await supabaseAdmin
            .from('lawyers')
            .select('office_id')
            .eq('id', doc.lawyer_id as string)
            .maybeSingle()
          officePathOk =
            typeof donoDoc?.office_id === 'string' && donoDoc.office_id === officeSeg
        }
      }
      if (!legadoOk && !officePathOk) {
        return Response.json({ error: 'Caminho de armazenamento fora do escopo do escritório.' }, { status: 403 })
      }
    }

    if (!fileUrlForm && !storagePath) {
      return Response.json(
        { error: 'Este documento não tem arquivo PDF vinculado. Reenvie o upload.' },
        { status: 400 }
      )
    }

    const download = await baixarPdfBytes({
      fileUrl: fileUrlForm,
      storagePath,
    })
    if ('error' in download) {
      return Response.json({ error: download.error }, { status: download.status })
    }

    const { bytes } = download
    if (bytes.length === 0) {
      return Response.json({ error: 'O arquivo PDF está vazio.' }, { status: 400 })
    }

    const { data: lawyerRow } = await sessao.supabase
      .from('lawyers')
      .select('plan')
      .eq('id', userId)
      .maybeSingle()
    const plan = String(lawyerRow?.plan || 'trial')
    const maxBytesPlano = limitesDoPlano(plan).anexoMaxBytes
    const paginas = await contarPaginas(bytes)
    const pdfOk = validarPdfPaginasETamanho({
      plan,
      sizeBytes: bytes.length,
      pages: paginas,
    })
    if (!pdfOk.ok) {
      return Response.json(
        {
          error: pdfOk.message,
          codigo: pdfOk.codigo,
          paginas,
          max_paginas: EXTRACAO_PDF_MAX_PAGINAS,
          max_bytes: maxBytesPlano,
        },
        { status: 413 },
      )
    }
    if (bytes.length > EXTRACAO_PDF_MAX_BYTES) {
      return Response.json({
        error: `PDF muito grande (${(bytes.length / (1024 * 1024)).toFixed(1)} MB). Limite: ${EXTRACAO_PDF_MAX_BYTES / (1024 * 1024)} MB. Divida o arquivo.`,
        limites: {
          max_bytes: EXTRACAO_PDF_MAX_BYTES,
          max_paginas: EXTRACAO_PDF_MAX_PAGINAS,
        },
      }, { status: 413 })
    }

    const cota = await checarEConsumirCota({
      userId,
      officeId: acesso.officeId,
      tipo: 'anexo',
      ip,
    })
    if (!cota.ok) return respostaCotaEsgotada(cota as CotaErro)

    const preparado = await prepararPdfBufferParaIa(
      bytes,
      (doc.title as string) || 'documento.pdf',
    )
    const base64 = bytes.toString('base64')
    let extracao: ExtracaoDocumentoPdf
    try {
      if (!preparado.precisaVisao && preparado.texto.length >= 80) {
        extracao = await chamarClaudeTexto(preparado.texto, userId)
      } else {
        extracao = await chamarClaudeVisao(base64, userId)
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Falha na análise do PDF'
      const lower = msg.toLowerCase()
      if (lower.includes('too large') || lower.includes('32') || lower.includes('request_too_large')) {
        return Response.json({
          error: 'O PDF excedeu o tamanho aceito pela API Claude (~32 MB no request). Reduza o arquivo.',
        }, { status: 413 })
      }
      if (lower.includes('timeout') || lower.includes('timed out')) {
        return Response.json({
          error: 'A análise demorou demais (timeout). Tente um PDF menor ou com menos páginas.',
        }, { status: 504 })
      }
      return Response.json({ error: `Falha na extração: ${msg}` }, { status: 502 })
    }

    const { error: updErr } = await supabaseAdmin
      .from('documents')
      .update({
        extracao_json: extracao,
        agent_type: doc.agent_type || EXTRACAO_PDF_AGENT_TYPE,
        content: extracao.resumo || `Extração PDF: ${doc.title || documentId}`,
        status: 'extracted',
      })
      .eq('id', documentId)

    if (updErr) {
      // Coluna ainda não migrada — devolve resultado sem persistir.
      if (/extracao_json/i.test(updErr.message)) {
        return Response.json({
          ok: true,
          document_id: documentId,
          extracao,
          persistido: false,
          aviso: 'Extração concluída, mas a coluna extracao_json ainda não existe no banco. Rode a migration 20260727_documents_extracao_json.sql.',
          paginas,
          modo_ia: preparado.precisaVisao ? 'visao' : 'texto',
        })
      }
      return Response.json({
        ok: true,
        document_id: documentId,
        extracao,
        persistido: false,
        aviso: `Extração ok, mas falhou ao salvar: ${updErr.message}`,
        paginas,
        modo_ia: preparado.precisaVisao ? 'visao' : 'texto',
      })
    }

    return Response.json({
      ok: true,
      document_id: documentId,
      extracao,
      persistido: true,
      paginas,
      modo_ia: preparado.precisaVisao ? 'visao' : 'texto',
      limites: {
        max_bytes: EXTRACAO_PDF_MAX_BYTES,
        max_paginas: EXTRACAO_PDF_MAX_PAGINAS,
      },
    })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro interno na extração'
    return Response.json({ error: msg }, { status: 500 })
  }
}
