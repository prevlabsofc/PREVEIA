/**
 * Gera Folha de Rosto Individualizada (.docx) a partir do modelo oficial.
 * Usa os mesmos dados da petição (form + escritório). Sem IA.
 */

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { createAdminClient } from '@/lib/supabase/admin'
import { mesclarAdvogadoComEscritorio } from '@/lib/escritorio'
import { montarLogoCabecalho } from '@/lib/documento-logo-server'
import { dadosSeguroDefesoDoForm } from '@/lib/seguro-defeso'
import {
  gerarFolhaRostoDocx,
  modeloFolhaRostoDisponivel,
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

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao?.user?.id) {
    return Response.json({ error: 'Não autenticado' }, { status: 401 })
  }
  const userId = sessao.user.id

  if (!modeloFolhaRostoDisponivel()) {
    return Response.json(
      {
        error:
          'Modelo oficial de folha de rosto não disponível. Pendência: não inventar substituto.',
        modeloDisponivel: false,
      },
      { status: 409 },
    )
  }

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return Response.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const formRaw = body.formData
  if (!formRaw || typeof formRaw !== 'object') {
    return Response.json({ error: 'formData obrigatório' }, { status: 400 })
  }
  const form: Record<string, string> = {}
  for (const [k, v] of Object.entries(formRaw as Record<string, unknown>)) {
    form[k] = v == null ? '' : String(v)
  }

  const previewOnly = body.previewOnly === true
  const admin = createAdminClient()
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
  const gerado = gerarFolhaRostoDocx(entrada, {
    logoDataUrl: logoCab.logo_data_url,
  })
  if (!gerado.modeloDisponivel || !gerado.buffer.length) {
    return Response.json(
      {
        error: gerado.avisos[0] || 'Falha ao gerar folha de rosto',
        pendencias: gerado.valores.pendencias,
        avisos: gerado.avisos,
      },
      { status: 409 },
    )
  }

  const htmlPreview = montarHtmlPreviewFolhaRosto(
    gerado.valores,
    entrada.escritorio,
    {
      pendenciasQuestionario: pendenciasQuestionarioDoForm(form),
      logoDataUrl: logoCab.logo_data_url,
      dadosParteAutora: entrada.dados,
    },
  )

  if (previewOnly) {
    return Response.json({
      htmlPreview,
      pendencias: [...gerado.valores.pendencias, ...pendenciasQBloq],
      divergencias: gerado.divergencias,
      provas: gerado.valores.provas,
      mapa: gerado.valores.mapa,
      avisos: gerado.avisos,
      fileName: nomeArquivoFolhaRosto(dados.nome),
    })
  }

  const pendenciasAll = [...gerado.valores.pendencias, ...pendenciasQBloq]
  if (pendenciasAll.length > 0 || gerado.divergencias.length > 0) {
    return Response.json(
      {
        error: 'Há pendências ou divergências — confirmação bloqueada',
        pendencias: pendenciasAll,
        divergencias: gerado.divergencias,
        avisos: gerado.avisos,
        htmlPreview,
      },
      { status: 409 },
    )
  }

  const fileName = nomeArquivoFolhaRosto(dados.nome)
  return new Response(new Uint8Array(gerado.buffer), {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'X-Pendencias': '0',
    },
  })
}
