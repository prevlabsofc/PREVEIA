/**
 * POST /api/cnis/extrair
 * Multipart: pdf (+ clientId opcional). Extrai CNIS por código + Haiku apoio.
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { extrairCnisDePdfBuffer } from '@/lib/cnis/server'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'
import type { Json } from '@/lib/supabase/database.types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const MAX_BYTES = 20 * 1024 * 1024

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const ip = ipDaRequisicao(req)
    if (!rateLimit(ip, 15, 60000)) {
      return Response.json(
        { error: 'Muitas requisições. Tente novamente em 1 minuto.' },
        { status: 429 },
      )
    }

    const officeId = contexto.acesso.officeId
    if (!officeId) {
      return Response.json(
        { error: 'Escritório não encontrado para este usuário.' },
        { status: 400 },
      )
    }

    const fd = await req.formData()
    const file = fd.get('pdf')
    if (!(file instanceof File)) {
      return Response.json({ error: 'Envie o PDF do CNIS no campo pdf.' }, { status: 400 })
    }
    if (file.size > MAX_BYTES) {
      return Response.json({ error: 'PDF maior que 20 MB.' }, { status: 400 })
    }
    if (!/pdf/i.test(file.type) && !file.name.toLowerCase().endsWith('.pdf')) {
      return Response.json({ error: 'Arquivo deve ser PDF.' }, { status: 400 })
    }

    const clientIdRaw = fd.get('clientId')
    const clientId =
      typeof clientIdRaw === 'string' && clientIdRaw.trim()
        ? clientIdRaw.trim()
        : null

    const buffer = Buffer.from(await file.arrayBuffer())
    const resultado = await extrairCnisDePdfBuffer({
      buffer,
      userId: contexto.sessao.user.id,
      officeId,
    })

    let extracaoId: string | null = null
    const { data: row, error: insertErr } = await contexto.sessao.supabase
      .from('cnis_extracoes')
      .insert({
        office_id: officeId,
        client_id: clientId,
        lawyer_id: contexto.sessao.user.id,
        nome_arquivo: file.name,
        nit: resultado.nit,
        cpf_segurado: resultado.cpf_segurado,
        nome_segurado: resultado.nome_segurado,
        vinculos: resultado.vinculos as unknown as Json,
        remuneracoes: resultado.remuneracoes as unknown as Json,
        indicadores: resultado.indicadores as unknown as Json,
        texto_bruto_chars: resultado.textoChars,
        usou_haiku: resultado.usouHaiku,
        status: 'rascunho',
      })
      .select('id')
      .maybeSingle()

    if (insertErr) {
      // Migration ainda não aplicada no projeto remoto — extrai mesmo assim.
      console.warn('[cnis/extrair] persistência:', insertErr.message)
    } else {
      extracaoId = row?.id ?? null
    }

    return Response.json({
      extracaoId,
      nit: resultado.nit,
      cpf_segurado: resultado.cpf_segurado,
      nome_segurado: resultado.nome_segurado,
      vinculos: resultado.vinculos,
      remuneracoes: resultado.remuneracoes,
      indicadores: resultado.indicadores,
      avisos: resultado.avisos,
      usouHaiku: resultado.usouHaiku,
      textoChars: resultado.textoChars,
      numPages: resultado.numPages,
    })
  } catch (e) {
    console.error('[cnis/extrair]', e)
    return Response.json(
      {
        error:
          e instanceof Error
            ? e.message
            : 'Falha ao extrair o CNIS. Tente outro PDF ou OCR.',
      },
      { status: 500 },
    )
  }
}
