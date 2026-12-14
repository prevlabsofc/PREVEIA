/**
 * Gera Folha de Rosto Individualizada (.docx) a partir do modelo oficial.
 * Usa os mesmos dados da petição (form + escritório). Sem IA.
 */

import { comLogRota } from '@/lib/api/log-rota'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { createAdminClient } from '@/lib/supabase/admin'
import { mesclarAdvogadoComEscritorio } from '@/lib/escritorio'
import { montarLogoCabecalho } from '@/lib/documento-logo-server'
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
import {
  pendenciasQuestionarioBloqueantesDoForm,
  pendenciasQuestionarioDoForm,
} from '@/lib/seguro-defeso/questionario-gaps'
import { chaveEditorSd } from '@/lib/seguro-defeso/edicao-manual'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const ROTA = '/api/seguro-defeso/folha-rosto'

function jsonErro(
  status: number,
  erro: string,
  codigo: string,
  extra?: Record<string, unknown>,
): Response {
  console.error(
    `[api] rota=${ROTA} falha codigo=${codigo} status=${status}`,
  )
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

    const admin = createAdminClient()

    // Preferir versão persistida/editada do documento (não recalcular tudo).
    if (documentId && !previewOnly) {
      const { data: docRow, error: docErr } = await admin
        .from('documents')
        .select('id, lawyer_id, form_data, content')
        .eq('id', documentId)
        .maybeSingle()
      if (docErr) {
        console.error(
          `[api] rota=${ROTA} falha codigo=DOC_LOAD status=500`,
        )
      } else if (docRow && String(docRow.lawyer_id || '') === userId) {
        const fd =
          docRow.form_data &&
          typeof docRow.form_data === 'object' &&
          !Array.isArray(docRow.form_data)
            ? (docRow.form_data as Record<string, unknown>)
            : {}
        const formDoc: Record<string, string> = { ...form }
        for (const [k, v] of Object.entries(fd)) {
          if (formDoc[k] == null || formDoc[k] === '') {
            formDoc[k] = v == null ? '' : String(v)
          } else if (k.startsWith('_sd_')) {
            formDoc[k] = v == null ? '' : String(v)
          }
        }
        form = formDoc

        const b64 = String(
          fd[chaveEditorSd('docx_folha_b64')] || '',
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
      nomeEscritorio: String(
        (officeRow as { nome?: string | null } | null)?.nome ||
          merged.office_name ||
          '',
      ).trim(),
      localEscritorio,
      advogadosAssinatura,
    })

    // Folha: só dados do escritório logado (não herdar endereço/telefone da matriz).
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

    const entrada = montarEntradaFolhaRosto({
      dados,
      form,
      office: officeRow as Parameters<typeof montarEntradaFolhaRosto>[0]['office'],
      advogados: advogadosAssinatura,
      telefoneExtra: telOffice || telLawyer || null,
      emailExtra: emailOffice || emailLawyer || null,
    })

    const logoCab = await montarLogoCabecalho({
      supabase: admin,
      userId,
      officeId,
      body,
    })

    const pendenciasQBloq = pendenciasQuestionarioBloqueantesDoForm(form)
    // Download: gera mesmo com pendências (UI já avisa). Preview também.
    const gerado = gerarFolhaRostoDocx(entrada, {
      logoDataUrl: logoCab.logo_data_url,
      gerarMesmoComPendencias: true,
    })

    const htmlPreview = montarHtmlPreviewFolhaRosto(
      gerado.valores,
      entrada.escritorio,
      {
        pendenciasQuestionario: pendenciasQuestionarioDoForm(form),
        logoDataUrl: logoCab.logo_data_url,
        dadosParteAutora: entrada.dados,
      },
    )

    const pendenciasAll = [...gerado.valores.pendencias, ...pendenciasQBloq]
    const fileName = nomeArquivoFolhaRosto(dados.nome)

    if (previewOnly) {
      return Response.json({
        htmlPreview,
        pendencias: pendenciasAll,
        divergencias: gerado.divergencias,
        provas: gerado.valores.provas,
        mapa: gerado.valores.mapa,
        avisos: gerado.avisos,
        modeloDisponivel: gerado.modeloDisponivel && gerado.buffer.length > 0,
        fileName,
      })
    }

    if (gerado.modeloDisponivel && gerado.buffer.length > 0) {
      return new Response(new Uint8Array(gerado.buffer), {
        status: 200,
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'Content-Disposition': `attachment; filename="${fileName}"`,
          'X-Pendencias': String(pendenciasAll.length),
          'X-Divergencias': String(gerado.divergencias.length),
          'X-Fonte': 'gerado',
        },
      })
    }

    return jsonErro(
      503,
      gerado.avisos[0] ||
        'Modelo oficial de folha de rosto não disponível no servidor.',
      gerado.modeloDisponivel ? 'FOLHA_BUFFER_VAZIO' : 'MODELO_INDISPONIVEL',
      {
        pendencias: pendenciasAll,
        divergencias: gerado.divergencias,
        avisos: gerado.avisos,
        htmlPreview,
        modeloDisponivel: false,
      },
    )
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Falha ao gerar folha de rosto'
    // Sem dados de cliente no log
    console.error(`[api] rota=${ROTA} falha codigo=EXCECAO status=500`)
    return jsonErro(500, msg, 'EXCECAO')
  }
}
