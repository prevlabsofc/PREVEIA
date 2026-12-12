/**
 * Gera petição a partir de modelo pessoal (docxtemplater no DOCX clonado).
 * Aceita clientId + extras; opcionalmente PDF, taskId, e persiste em documents.
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { gerarDocxDeTemplate } from '@/lib/modelos-pessoais/gerar-docx'
import { injetarLogoCabecalhoDocx } from '@/lib/modelos-pessoais/docx-injetar-logo'
import {
  aplicarDadosNoPreview,
  gerarPdfDoTexto,
} from '@/lib/modelos-pessoais/gerar-pdf'
import { montarLogoCabecalho } from '@/lib/documento-logo-server'
import {
  baixarArquivoModelo,
  montarDadosModeloPessoal,
  obterModeloPessoal,
  registrarUsoModelo,
} from '@/lib/modelos-pessoais/repositorio'
import { montarMapaVariaveis } from '@/lib/modelos/substituir'
import { revisarDadosPeticao } from '@/lib/ia/revisao-pre-geracao'
import {
  checarEConsumirCota,
  respostaCotaEsgotada,
  type CotaErro,
} from '@/lib/planos/cota'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = ipDaRequisicao(req)
    if (!rateLimit(`mp-gerar:${ip}`, 30, 60000)) {
      return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
    }

    const { id } = await ctx.params
    const { sessao, acesso } = contexto
    const { supabase, user } = sessao

    const cota = await checarEConsumirCota({
      userId: user.id,
      officeId: acesso.officeId,
      tipo: 'peticao',
      ip,
    })
    if (!cota.ok) return respostaCotaEsgotada(cota as CotaErro)

    const body = (await req.json()) as {
      clientId?: string
      extras?: Record<string, string>
      salvarDocumento?: boolean
      titulo?: string
      cienciaAlertas?: boolean
      ignorarAlertas?: boolean
      formRevisao?: Record<string, string>
      formato?: 'docx' | 'pdf' | 'ambos'
      taskId?: string | null
      incluir_logo?: boolean
      incluirLogo?: boolean
      logo_align?: string
      logoAlign?: string
    }

    const { data: modelo, error } = await obterModeloPessoal(supabase, id)
    if (error || !modelo) {
      return Response.json({ error: error || 'Modelo não encontrado' }, { status: 404 })
    }

    if (modelo.status === 'rascunho') {
      return Response.json(
        { error: 'Aprove o modelo (lado a lado) antes de gerar petições.' },
        { status: 400 },
      )
    }

    if (!modelo.arquivo_template_path) {
      return Response.json({ error: 'Modelo sem template DOCX clonado.' }, { status: 400 })
    }

    if (!body.cienciaAlertas && !body.ignorarAlertas && body.formRevisao) {
      const alertas = revisarDadosPeticao(body.formRevisao, 'modelo-pessoal')
      if (alertas.length) {
        return Response.json(
          {
            precisaRevisao: true,
            alertas,
            mensagem: 'Há alertas na revisão. Corrija ou confirme ciência para gerar mesmo assim.',
          },
          { status: 409 },
        )
      }
    }

    let cliente: Record<string, unknown> | null = null
    if (body.clientId) {
      const { data: c } = await supabase.from('clients').select('*').eq('id', body.clientId).maybeSingle()
      cliente = c
    }

    const { data: advogado } = await supabase.from('lawyers').select('*').eq('id', user.id).maybeSingle()

    const mapaCanonico = montarMapaVariaveis({
      cliente: cliente as never,
      advogado: advogado as never,
      extras: body.extras || {},
    })

    const dados = montarDadosModeloPessoal({
      variaveis: modelo.variaveis,
      extras: body.extras || {},
      mapaClienteAdvogado: mapaCanonico,
    })

    for (const v of modelo.variaveis) {
      if (v.variavel === false) continue
      if (v.mapa_canonico && mapaCanonico[v.mapa_canonico] && !dados[v.chave]) {
        dados[v.chave] = mapaCanonico[v.mapa_canonico]
      }
      if (!dados[v.chave]) {
        const aliases: Record<string, string[]> = {
          cliente_nome: ['nome_cliente', 'nome'],
          cliente_cpf: ['cpf_cliente', 'cpf'],
          cliente_endereco: ['endereco_cliente', 'endereco', 'endereco_completo'],
        }
        for (const [k, al] of Object.entries(aliases)) {
          if (v.chave === k || al.includes(v.chave)) {
            for (const a of [k, ...al]) {
              if (mapaCanonico[a]) {
                dados[v.chave] = mapaCanonico[a]
                break
              }
            }
          }
        }
      }
    }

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
      body: body as Record<string, unknown>,
    })

    let docxBuf = gerarDocxDeTemplate(templateBuf, dados)
    docxBuf = await injetarLogoCabecalhoDocx(docxBuf, {
      logoDataUrl: logoCab.logo_data_url,
      align: logoCab.logo_align,
      incluirLogo: logoCab.incluir_logo,
    })
    const textoPreenchido = aplicarDadosNoPreview(modelo.preview_clone || '', dados)
    const titulo =
      body.titulo ||
      `${modelo.nome} — ${(cliente?.name as string) || 'Cliente'}`

    let documentId: string | null = null
    if (body.salvarDocumento !== false) {
      const { data: doc, error: docErr } = await supabase
        .from('documents')
        .insert({
          lawyer_id: user.id,
          client_id: body.clientId || null,
          title: titulo,
          content: textoPreenchido,
          agent_type: 'modelo-pessoal',
        })
        .select('id')
        .single()
      if (!docErr && doc) {
        documentId = doc.id
        if (body.taskId) {
          await supabase
            .from('tasks')
            .update({ document_id: doc.id })
            .eq('id', body.taskId)
        }
      }
    }

    const formato = body.formato || 'docx'

    void registrarUsoModelo(supabase, {
      modelo_id: modelo.id,
      lawyer_id: user.id,
      client_id: body.clientId || null,
      document_id: documentId,
      task_id: body.taskId || null,
      titulo,
      formato: formato === 'pdf' ? 'pdf' : 'docx',
    })

    if (formato === 'pdf') {
      const pdfBuf = gerarPdfDoTexto({
        titulo,
        texto: textoPreenchido,
        cabecalho: modelo.autor_nome ? `Modelo de ${modelo.autor_nome}` : null,
        logoDataUrl: logoCab.logo_data_url,
        logoAlign: logoCab.logo_align,
        incluirLogo: logoCab.incluir_logo,
      })
      return new Response(new Uint8Array(pdfBuf), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${encodeURIComponent(titulo)}.pdf"`,
          'X-Modelo-Id': modelo.id,
          'X-Document-Id': documentId || '',
        },
      })
    }

    if (formato === 'ambos') {
      const pdfBuf = gerarPdfDoTexto({
        titulo,
        texto: textoPreenchido,
        cabecalho: modelo.autor_nome ? `Modelo de ${modelo.autor_nome}` : null,
        logoDataUrl: logoCab.logo_data_url,
        logoAlign: logoCab.logo_align,
        incluirLogo: logoCab.incluir_logo,
      })
      // Multipart simples via JSON base64 (UI baixa os dois)
      return Response.json({
        titulo,
        documentId,
        docxBase64: docxBuf.toString('base64'),
        pdfBase64: pdfBuf.toString('base64'),
      })
    }

    return new Response(new Uint8Array(docxBuf), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(titulo)}.docx"`,
        'X-Modelo-Id': modelo.id,
        'X-Modelo-Autor': modelo.autor_nome || '',
        'X-Document-Id': documentId || '',
        'X-Modelo-Versao': String(modelo.versao),
      },
    })
  } catch (e: unknown) {
    console.error('[modelos-pessoais/gerar]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao gerar documento' },
      { status: 500 },
    )
  }
}
