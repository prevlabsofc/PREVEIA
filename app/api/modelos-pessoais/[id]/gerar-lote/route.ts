/**
 * Gera o modelo pessoal para vários clientes → ZIP com um DOCX por cliente.
 */

import PizZip from 'pizzip'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { gerarDocxDeTemplate } from '@/lib/modelos-pessoais/gerar-docx'
import { injetarLogoCabecalhoDocx } from '@/lib/modelos-pessoais/docx-injetar-logo'
import { montarLogoCabecalho } from '@/lib/documento-logo-server'
import {
  baixarArquivoModelo,
  montarDadosModeloPessoal,
  obterModeloPessoal,
  registrarUsoModelo,
} from '@/lib/modelos-pessoais/repositorio'
import { montarMapaVariaveis } from '@/lib/modelos/substituir'
import {
  checarEConsumirCota,
  respostaCotaEsgotada,
  type CotaErro,
} from '@/lib/planos/cota'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

function slugNome(s: string): string {
  return (s || 'cliente')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 60) || 'cliente'
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = ipDaRequisicao(req)
    if (!rateLimit(`mp-lote:${ip}`, 10, 60000)) {
      return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
    }

    const { id } = await ctx.params
    const { sessao, acesso } = contexto
    const { supabase, user } = sessao

    const body = (await req.json()) as {
      clientIds?: string[]
      extrasGlobais?: Record<string, string>
      salvarDocumentos?: boolean
    }

    const clientIds = Array.from(new Set((body.clientIds || []).filter(Boolean))).slice(0, 40)
    if (clientIds.length < 1) {
      return Response.json({ error: 'Selecione ao menos um cliente.' }, { status: 400 })
    }

    const { data: modelo, error } = await obterModeloPessoal(supabase, id)
    if (error || !modelo) {
      return Response.json({ error: error || 'Modelo não encontrado' }, { status: 404 })
    }
    if (modelo.status === 'rascunho' || !modelo.arquivo_template_path) {
      return Response.json({ error: 'Modelo ainda não aprovado ou sem template.' }, { status: 400 })
    }

    // Consome 1 cota por arquivo (até o limite do lote)
    for (let i = 0; i < clientIds.length; i++) {
      const cota = await checarEConsumirCota({
        userId: user.id,
        officeId: acesso.officeId,
        tipo: 'peticao',
        ip,
      })
      if (!cota.ok) {
        if (i === 0) return respostaCotaEsgotada(cota as CotaErro)
        break
      }
    }

    const { data: advogado } = await supabase.from('lawyers').select('*').eq('id', user.id).maybeSingle()
    const { data: clients } = await supabase.from('clients').select('*').in('id', clientIds)
    const byId = Object.fromEntries((clients || []).map((c) => [c.id, c]))

    const { buffer: templateBuf, error: dlErr } = await baixarArquivoModelo(
      supabase,
      modelo.arquivo_template_path,
    )
    if (dlErr || !templateBuf) {
      return Response.json({ error: dlErr || 'Falha ao baixar template' }, { status: 500 })
    }

    const logoCab = await montarLogoCabecalho({
      supabase,
      userId: user.id,
      officeId: acesso.officeId,
      body: (body || {}) as Record<string, unknown>,
    })

    const zip = new PizZip()
    let gerados = 0

    for (const cid of clientIds) {
      const cliente = byId[cid]
      if (!cliente) continue
      const mapaCanonico = montarMapaVariaveis({
        cliente: cliente as never,
        advogado: advogado as never,
        extras: body.extrasGlobais || {},
      })
      const dados = montarDadosModeloPessoal({
        variaveis: modelo.variaveis,
        extras: body.extrasGlobais || {},
        mapaClienteAdvogado: mapaCanonico,
      })
      let docxBuf = gerarDocxDeTemplate(templateBuf, dados)
      docxBuf = await injetarLogoCabecalhoDocx(docxBuf, {
        logoDataUrl: logoCab.logo_data_url,
        align: logoCab.logo_align,
        incluirLogo: logoCab.incluir_logo,
      })
      const titulo = `${modelo.nome} — ${cliente.name || 'Cliente'}`
      zip.file(`${slugNome(String(cliente.name || 'cliente'))}.docx`, docxBuf)
      gerados++

      let documentId: string | null = null
      if (body.salvarDocumentos !== false) {
        const { data: doc } = await supabase
          .from('documents')
          .insert({
            lawyer_id: user.id,
            client_id: cid,
            title: titulo,
            content: modelo.preview_clone || '',
            agent_type: 'modelo-pessoal',
          })
          .select('id')
          .single()
        documentId = doc?.id || null
      }

      void registrarUsoModelo(supabase, {
        modelo_id: modelo.id,
        lawyer_id: user.id,
        client_id: cid,
        document_id: documentId,
        titulo,
        formato: 'zip',
      })
    }

    if (!gerados) {
      return Response.json({ error: 'Nenhum cliente válido para gerar.' }, { status: 400 })
    }

    const out = zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' })
    const zipName = `${slugNome(modelo.nome)}_lote.zip`
    return new Response(new Uint8Array(out), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(zipName)}"`,
        'X-Modelo-Id': modelo.id,
        'X-Gerados': String(gerados),
      },
    })
  } catch (e: unknown) {
    console.error('[modelos-pessoais/gerar-lote]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao gerar lote' },
      { status: 500 },
    )
  }
}
