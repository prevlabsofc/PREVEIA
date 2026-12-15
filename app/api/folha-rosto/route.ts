/**
 * Rota genérica de folha de rosto (.docx) para qualquer tipo de peça.
 * Alias legado: /api/seguro-defeso/folha-rosto
 */

import { comLogRota } from '@/lib/api/log-rota'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { createAdminClient } from '@/lib/supabase/admin'
import { mesclarAdvogadoComEscritorio } from '@/lib/escritorio'
import { montarLogoCabecalho } from '@/lib/documento-logo-server'
import { gerarFolhaRosto } from '@/lib/folha-rosto/gerar-folha-rosto'
import { mapearEntradaFolhaRosto } from '@/lib/folha-rosto/mapeamentos'
import { normalizarTipoFolha } from '@/lib/folha-rosto/config-por-tipo'
import {
  CHAVE_FORM_FOLHA_DOCX_B64,
  normalizarPosicaoFolha,
} from '@/lib/folha-rosto/posicao'
import type { EscritorioFolhaRosto } from '@/lib/folha-rosto/tipos'
import { dadosSeguroDefesoDoForm } from '@/lib/seguro-defeso'
import {
  gerarFolhaRostoDocx,
  montarHtmlPreviewFolhaRosto,
  nomeArquivoFolhaRosto,
} from '@/lib/seguro-defeso/folha-rosto'
import {
  formatarOabFolha,
  montarEntradaFolhaRosto,
} from '@/lib/seguro-defeso/folha-rosto-entrada'
import { chaveEditorSd } from '@/lib/seguro-defeso/edicao-manual'
import { highlightCompletarHtml } from '@/lib/peticao/completar'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const ROTA = '/api/folha-rosto'

function jsonErro(
  status: number,
  erro: string,
  codigo: string,
  extra?: Record<string, unknown>,
): Response {
  console.error(`[api] rota=${ROTA} falha codigo=${codigo} status=${status}`)
  return Response.json({ erro, codigo, error: erro, ...extra }, { status })
}

export async function POST(req: Request) {
  return comLogRota(ROTA, () => handleFolhaRosto(req), {
    erroGenerico: 'Falha ao gerar folha de rosto',
  })
}

async function handleFolhaRosto(req: Request): Promise<Response> {
  try {
    const sessao = await sessaoDaRequisicao(req)
    if (!sessao?.user?.id) {
      return jsonErro(401, 'Não autenticado', 'NAO_AUTENTICADO')
    }
    const userId = sessao.user.id

    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return jsonErro(400, 'JSON inválido', 'JSON_INVALIDO')
    }

    const formRaw = body.formData
    if (!formRaw || typeof formRaw !== 'object') {
      return jsonErro(400, 'formData obrigatório', 'FORM_DATA_OBRIGATORIO')
    }
    let form: Record<string, string> = {}
    for (const [k, v] of Object.entries(formRaw as Record<string, unknown>)) {
      form[k] = v == null ? '' : String(v)
    }

    const previewOnly = body.previewOnly === true
    const documentId =
      typeof body.documentId === 'string' ? body.documentId.trim() : ''
    const agentKey = String(
      body.agentType || body.agentKey || form.agent_type || 'salario-maternidade',
    )
    const tipo = normalizarTipoFolha(agentKey)
    void normalizarPosicaoFolha(form.posicao_folha_rosto || body.posicaoFolha)

    const admin = createAdminClient()

    // Preferir versão persistida (não recalcular a cada download).
    if (documentId && !previewOnly) {
      const { data: docRow } = await admin
        .from('documents')
        .select('id, lawyer_id, form_data, content')
        .eq('id', documentId)
        .maybeSingle()
      if (docRow && String(docRow.lawyer_id || '') === userId) {
        const fd =
          docRow.form_data &&
          typeof docRow.form_data === 'object' &&
          !Array.isArray(docRow.form_data)
            ? (docRow.form_data as Record<string, unknown>)
            : {}
        for (const [k, v] of Object.entries(fd)) {
          if (form[k] == null || form[k] === '') {
            form[k] = v == null ? '' : String(v)
          }
        }
        const b64 = String(
          fd[CHAVE_FORM_FOLHA_DOCX_B64] ||
            fd[chaveEditorSd('docx_folha_b64')] ||
            '',
        ).trim()
        if (b64) {
          try {
            const buffer = Buffer.from(b64, 'base64')
            if (buffer.length > 0) {
              const fileName = nomeArquivoFolhaRosto(
                String(form.nome || 'Cliente'),
              )
              return new Response(new Uint8Array(buffer), {
                status: 200,
                headers: {
                  'Content-Type':
                    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                  'Content-Disposition': `attachment; filename="${fileName}"`,
                  'X-Fonte': 'persistido',
                },
              })
            }
          } catch {
            console.error(
              `[api] rota=${ROTA} falha codigo=DOCX_B64_INVALIDO status=500`,
            )
          }
        }
      }
    }

    const { data: lawyerRow } = await admin
      .from('lawyers')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    const officeId = (lawyerRow as { office_id?: string | null } | null)?.office_id
    let officeRow: Record<string, unknown> | null = null
    let matrizRow: Record<string, unknown> | null = null
    if (officeId) {
      const { data: office } = await admin
        .from('offices')
        .select(
          'nome, logo_url, email_intimacao, email_comercial, telefone, cidade, uf, oab_sociedade, parent_office_id, cep, logradouro, numero, complemento, bairro',
        )
        .eq('id', officeId)
        .maybeSingle()
      officeRow = office
      const parentId = (office as { parent_office_id?: string | null } | null)
        ?.parent_office_id
      if (parentId) {
        const { data: matriz } = await admin
          .from('offices')
          .select(
            'nome, logo_url, email_intimacao, email_comercial, telefone, cidade, uf, oab_sociedade, cep, logradouro, numero, complemento, bairro',
          )
          .eq('id', parentId)
          .maybeSingle()
        matrizRow = matriz
      }
    }

    const merged = mesclarAdvogadoComEscritorio(
      (lawyerRow || {}) as Record<string, unknown>,
      officeRow as Parameters<typeof mesclarAdvogadoComEscritorio>[1],
      matrizRow as Parameters<typeof mesclarAdvogadoComEscritorio>[2],
    )

    const officeNome = String(
      (officeRow as { nome?: string | null } | null)?.nome || '',
    )
      .trim()
      .toLowerCase()

    const advogadosAssinatura: { nome: string; oab: string }[] = []
    if (officeId) {
      const { data: membros } = await admin
        .from('lawyers')
        .select('id, name, oab_number, oab_uf')
        .eq('office_id', officeId)
        .limit(20)
      const ordenados = [...(membros || [])].sort((a, b) => {
        if (String(a.id) === userId) return -1
        if (String(b.id) === userId) return 1
        return 0
      })
      for (const m of ordenados) {
        const nome = String(m.name || '').trim()
        if (!nome) continue
        if (officeNome && nome.toLowerCase() === officeNome) continue
        advogadosAssinatura.push({
          nome,
          oab: formatarOabFolha(m.oab_uf, m.oab_number),
        })
      }
    }
    if (!advogadosAssinatura.length) {
      const nome = String(
        (lawyerRow as { name?: string } | null)?.name || merged.name || '',
      ).trim()
      const uf = String(
        (lawyerRow as { oab_uf?: string } | null)?.oab_uf || '',
      ).trim()
      const num = String(
        (lawyerRow as { oab_number?: string } | null)?.oab_number || '',
      ).trim()
      if (nome && (!officeNome || nome.toLowerCase() !== officeNome)) {
        advogadosAssinatura.push({
          nome,
          oab: formatarOabFolha(uf, num),
        })
      }
    }

    const telOffice = String(
      (officeRow as { telefone?: string | null } | null)?.telefone || '',
    ).trim()
    const emailOffice =
      String(
        (officeRow as { email_intimacao?: string | null } | null)
          ?.email_intimacao || '',
      ).trim() ||
      String(
        (officeRow as { email_comercial?: string | null } | null)
          ?.email_comercial || '',
      ).trim()
    const telLawyer = String(
      (lawyerRow as { phone?: string | null; whatsapp?: string | null } | null)
        ?.whatsapp ||
        (lawyerRow as { phone?: string | null } | null)?.phone ||
        '',
    ).trim()
    const emailLawyer = String(
      (lawyerRow as { email?: string | null } | null)?.email || '',
    ).trim()

    const faltantesEsc: string[] = []
    const escritorio: EscritorioFolhaRosto = {
      nome: String(
        (officeRow as { nome?: string | null } | null)?.nome ||
          merged.office_name ||
          '',
      ).trim(),
      advogados: advogadosAssinatura,
      endereco: String(merged.endereco || '').trim(),
      telefones: telOffice || telLawyer,
      email: emailOffice || emailLawyer,
      faltantes: faltantesEsc,
    }

    const logoCab = await montarLogoCabecalho({
      supabase: admin,
      userId,
      officeId,
      body,
    })

    let buffer: Buffer = Buffer.alloc(0)
    let pendencias: string[] = []
    let avisos: string[] = []
    let htmlPreview = ''
    let mapa: Record<string, string> = {}
    let modeloDisponivel = false

    if (tipo === 'seguro-defeso') {
      const localEscritorio = [
        String(
          (officeRow as { cidade?: string | null } | null)?.cidade ||
            merged.cidade ||
            '',
        ).trim(),
        String(
          (officeRow as { uf?: string | null } | null)?.uf || merged.estado || '',
        )
          .trim()
          .toUpperCase(),
      ]
        .filter(Boolean)
        .join('/')
      const dados = dadosSeguroDefesoDoForm(form, {
        nomeEscritorio: escritorio.nome || '',
        localEscritorio,
        advogadosAssinatura,
      })
      const entrada = montarEntradaFolhaRosto({
        dados,
        form,
        office: officeRow as Parameters<typeof montarEntradaFolhaRosto>[0]['office'],
        advogados: advogadosAssinatura,
        telefoneExtra: telOffice || telLawyer || null,
        emailExtra: emailOffice || emailLawyer || null,
      })
      const gerado = gerarFolhaRostoDocx(entrada, {
        logoDataUrl: logoCab.logo_data_url,
        gerarMesmoComPendencias: true,
      })
      buffer = gerado.buffer
      pendencias = gerado.valores.pendencias
      avisos = gerado.avisos
      mapa = gerado.valores.mapa
      modeloDisponivel = gerado.modeloDisponivel && gerado.buffer.length > 0
      htmlPreview = montarHtmlPreviewFolhaRosto(
        gerado.valores,
        entrada.escritorio,
        {
          logoDataUrl: logoCab.logo_data_url,
          dadosParteAutora: entrada.dados,
        },
      )
    } else {
      const entrada = mapearEntradaFolhaRosto({
        agentKey,
        form,
        escritorio,
      })
      const gerado = gerarFolhaRosto(entrada, {
        logoDataUrl: logoCab.logo_data_url,
        gerarMesmoComPendencias: true,
      })
      buffer = gerado.buffer
      pendencias = gerado.pendencias
      avisos = gerado.avisos
      mapa = gerado.valores.mapa
      modeloDisponivel = gerado.modeloDisponivel && gerado.buffer.length > 0
      htmlPreview = highlightCompletarHtml(
        `<div class="folha-preview"><pre style="white-space:pre-wrap;font-family:Times New Roman,serif;font-size:12px;">${Object.entries(
          mapa,
        )
          .map(([k, v]) => `${k}: ${v}`)
          .join('\n')}</pre></div>`,
      )
    }

    const fileName = nomeArquivoFolhaRosto(String(form.nome || 'Cliente'))

    if (previewOnly) {
      return Response.json({
        htmlPreview,
        pendencias,
        avisos,
        mapa,
        modeloDisponivel,
        fileName,
        tipo,
      })
    }

    if (modeloDisponivel && buffer.length > 0) {
      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'Content-Disposition': `attachment; filename="${fileName}"`,
          'X-Pendencias': String(pendencias.length),
          'X-Fonte': 'gerado',
          'X-Tipo': tipo,
        },
      })
    }

    return jsonErro(
      503,
      avisos[0] || 'Modelo oficial de folha de rosto não disponível no servidor.',
      'MODELO_INDISPONIVEL',
      { pendencias, avisos, htmlPreview, modeloDisponivel: false },
    )
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Falha ao gerar folha de rosto'
    console.error(`[api] rota=${ROTA} falha codigo=EXCECAO status=500`)
    return jsonErro(500, msg, 'EXCECAO')
  }
}
