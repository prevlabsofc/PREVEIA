/**
 * Relatório de Conferência Jurídica e Documental (interno).
 * Usa Anexo V2 como system prompt. NÃO inclui dados de cliente em logs.
 * Saída: JSON estruturado (6 pontos + classificação). Retry 1x se JSON inválido.
 *
 * Cota: mesma via `checarEConsumirCota` (tipo mensagem) das demais gerações.
 * Se a cota estourar, devolve relatório determinístico (sem IA) + aviso — não bloqueia.
 */

import Anthropic from '@anthropic-ai/sdk'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { MODELO_AUX } from '@/lib/ia/modelos'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import {
  checarEConsumirCota,
  type CotaErro,
} from '@/lib/planos/cota'
import { montarLogoCabecalho } from '@/lib/documento-logo-server'
import {
  dadosSeguroDefesoDoForm,
  montarConteudoSeguroDefeso,
} from '@/lib/seguro-defeso'
import { INSTRUCOES_IA_SEGURO_DEFESO_V2 } from '@/lib/seguro-defeso/instrucoes-ia'
import {
  SCHEMA_RELATORIO_CONFERENCIA_HINT,
  extrairJsonRelatorio,
  montarRelatorioDeterministico,
  type RelatorioConferenciaSeguroDefeso,
} from '@/lib/seguro-defeso/relatorio-conferencia'
import { CHAVE_FORM_AJUSTES_LINGUAGEM } from '@/lib/folha-rosto/posicao'
import {
  gerarFolhaRostoDocx,
  modeloFolhaRostoDisponivel,
} from '@/lib/seguro-defeso/folha-rosto'
import { montarEntradaFolhaRosto } from '@/lib/seguro-defeso/folha-rosto-entrada'
import {
  avisosCamposSemDestinoDoForm,
  pendenciasQuestionarioBloqueantesDoForm,
  pendenciasQuestionarioDoForm,
} from '@/lib/seguro-defeso/questionario-gaps'
import { createAdminClient } from '@/lib/supabase/admin'
import { mesclarAdvogadoComEscritorio } from '@/lib/escritorio'

export const runtime = 'nodejs'

function ajustesDoForm(
  form: Record<string, string>,
): Array<{ antes: string; depois: string }> {
  const raw = String(form[CHAVE_FORM_AJUSTES_LINGUAGEM] || '').trim()
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (x): x is { antes: string; depois: string } =>
          !!x &&
          typeof x === 'object' &&
          typeof (x as { antes?: unknown }).antes === 'string' &&
          typeof (x as { depois?: unknown }).depois === 'string',
      )
      .map((x) => ({
        antes: x.antes.trim().slice(0, 120),
        depois: x.depois.trim().slice(0, 120),
      }))
      .filter((x) => x.antes && x.depois)
  } catch {
    return []
  }
}

function mesclarAjustes(
  rel: RelatorioConferenciaSeguroDefeso,
  form: Record<string, string>,
): RelatorioConferenciaSeguroDefeso {
  const fromForm = ajustesDoForm(form)
  const fromRel = rel.ajustes_linguagem || []
  if (!fromForm.length && !fromRel.length) return rel
  const seen = new Set<string>()
  const out: Array<{ antes: string; depois: string }> = []
  for (const a of [...fromRel, ...fromForm]) {
    const key = `${a.antes}→${a.depois}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(a)
  }
  return { ...rel, ajustes_linguagem: out }
}

const SYSTEM = `${INSTRUCOES_IA_SEGURO_DEFESO_V2}

---
TAREFA DESTA CHAMADA (somente relatório interno):
Gere APENAS o Relatório de Conferência Jurídica e Documental em JSON válido, sem markdown fora do JSON.
Não altere a matriz V3. Não invente fatos, jurisprudência, datas ou valores.
Se o modelo oficial de folha de rosto não estiver disponível, sinalize pendência (não invente substituto).
Schema:
${SCHEMA_RELATORIO_CONFERENCIA_HINT}
`

async function chamarIaRelatorio(
  anthropic: Anthropic,
  userPayload: string,
  userId: string,
): Promise<string> {
  const completion = await anthropic.messages.create({
    model: MODELO_AUX,
    max_tokens: 2500,
    system: SYSTEM,
    messages: [{ role: 'user', content: userPayload }],
  })
  void registrarIaUsage({
    userId,
    acao: 'seguro_defeso_relatorio',
    modelo: MODELO_AUX,
    ...usageDeRespostaAnthropic(completion.usage),
  })
  const block = completion.content.find((c) => c.type === 'text')
  return block && block.type === 'text' ? block.text : ''
}

export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao?.user?.id) {
    return Response.json({ error: 'Não autenticado' }, { status: 401 })
  }
  const userId = sessao.user.id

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

  const admin = createAdminClient()
  const { data: lawyerRow } = await admin
    .from('lawyers')
    .select('*')
    .eq('id', userId)
    .maybeSingle()
  const officeId = (lawyerRow as { office_id?: string | null } | null)?.office_id
  let officeRow: Record<string, unknown> | null = null
  if (officeId) {
    const { data: office } = await admin
      .from('offices')
      .select(
        'nome, logo_url, email_intimacao, email_comercial, telefone, cidade, uf, oab_sociedade, cep, logradouro, numero, complemento, bairro, parent_office_id',
      )
      .eq('id', officeId)
      .maybeSingle()
    officeRow = office
  }

  const merged = mesclarAdvogadoComEscritorio(
    (lawyerRow || {}) as Record<string, unknown>,
    officeRow as Parameters<typeof mesclarAdvogadoComEscritorio>[1],
    null,
  )

  const advogadosAssinatura: { nome: string; oab: string }[] = []
  if (officeId) {
    const { data: membros } = await admin
      .from('lawyers')
      .select('name, oab_number, oab_uf')
      .eq('office_id', officeId)
      .limit(20)
    for (const m of membros || []) {
      const nome = String(m.name || '').trim()
      if (!nome) continue
      const uf = String(m.oab_uf || '').trim().toUpperCase()
      const num = String(m.oab_number || '').trim()
      advogadosAssinatura.push({
        nome,
        oab: uf
          ? `OAB/${uf}${num ? ` nº ${num}` : ''}`
          : num
            ? `OAB nº ${num}`
            : 'OAB',
      })
    }
  }
  if (!advogadosAssinatura.length) {
    const nome = String(
      (lawyerRow as { name?: string } | null)?.name ||
        merged.name ||
        'Advogado(a)',
    ).trim()
    const uf = String((lawyerRow as { oab_uf?: string } | null)?.oab_uf || '')
      .trim()
      .toUpperCase()
    const num = String(
      (lawyerRow as { oab_number?: string } | null)?.oab_number || '',
    ).trim()
    advogadosAssinatura.push({
      nome,
      oab: uf
        ? `OAB/${uf}${num ? ` nº ${num}` : ''}`
        : num
          ? `OAB nº ${num}`
          : 'OAB',
    })
  }

  const localEscritorio = [
    String(merged.cidade || '').trim(),
    String(merged.estado || '').trim().toUpperCase(),
  ]
    .filter(Boolean)
    .join('/')

  const dados = dadosSeguroDefesoDoForm(form, {
    nomeEscritorio: String(merged.office_name || '').trim(),
    localEscritorio,
    advogadosAssinatura,
  })

  const conteudo = montarConteudoSeguroDefeso(dados)
  const entrada = montarEntradaFolhaRosto({
    dados,
    form,
    office: officeRow as Parameters<typeof montarEntradaFolhaRosto>[0]['office'],
    advogados: advogadosAssinatura,
  })

  const logoCab = await montarLogoCabecalho({
    supabase: admin,
    userId,
    officeId,
    body,
  })

  const modeloOk = modeloFolhaRostoDisponivel()
  const folha = modeloOk
    ? gerarFolhaRostoDocx(entrada, { logoDataUrl: logoCab.logo_data_url })
    : null
  const pendenciasFolha = [
    ...(folha?.valores.pendencias || [
      'Modelo oficial de folha de rosto não disponível',
    ]),
    ...pendenciasQuestionarioBloqueantesDoForm(form),
  ]
  const divergencias = folha?.divergencias || []
  const avisosFolha = folha?.avisos || []
  const avisosQ = [
    ...avisosCamposSemDestinoDoForm(form),
    ...pendenciasQuestionarioDoForm(form)
      .filter((p) => !pendenciasQuestionarioBloqueantesDoForm(form).includes(p))
      .map((p) => `[PENDENTE: ${p}]`),
  ]
  const pendenciasQBloq = pendenciasQuestionarioBloqueantesDoForm(form).map(
    (p) => `[PENDENTE: ${p}]`,
  )

  const baseDeterministico = {
    pendenciasFolha,
    divergencias,
    avisosPeca: conteudo.avisos,
    avisosFolha,
    avisosExtras: avisosQ,
    pendenciasQuestionario: pendenciasQuestionarioBloqueantesDoForm(form),
    modeloFolhaDisponivel: modeloOk,
    resumo: {
      temNome: Boolean(dados.nome),
      temCpf: Boolean(dados.cpf),
      protocolo: dados.protocolo,
      der: dados.der,
      houveRecurso: dados.houveRecurso,
      temEntrevista: Boolean(dados.entrevistaIntegral),
      temTeses: Boolean(dados.tesesIndividualizadas),
    },
  }

  // Cota unificada (mesmo helper das outras gerações auxiliares).
  const cota = await checarEConsumirCota({
    userId,
    officeId,
    tipo: 'mensagem',
    origem: 'app',
    referencia: 'seguro_defeso_relatorio',
  })

  if (!cota.ok) {
    const err = cota as CotaErro
    const det = montarRelatorioDeterministico({
      ...baseDeterministico,
      avisosExtras: [
        ...avisosQ,
        `Cota de IA indisponível (${err.codigo}): relatório sem análise por IA.`,
      ],
    })
    return Response.json({
      relatorio: mesclarAjustes(det, form),
      pendenciasFolha,
      divergencias,
      modeloFolhaDisponivel: modeloOk,
      avisos: det.avisos,
      cotaEsgotada: true,
      semIa: true,
    })
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    const det = montarRelatorioDeterministico({
      ...baseDeterministico,
      avisosExtras: [
        ...avisosQ,
        'ANTHROPIC_API_KEY não configurada — relatório determinístico.',
      ],
    })
    return Response.json({
      relatorio: mesclarAjustes(det, form),
      pendenciasFolha,
      divergencias,
      modeloFolhaDisponivel: modeloOk,
      avisos: det.avisos,
      semIa: true,
    })
  }

  const userPayload = [
    'Conferência interna Seguro-Defeso (sem protocolo automático).',
    `Modelo folha disponível: ${modeloOk ? 'sim' : 'não'}.`,
    `Pendências da folha: ${JSON.stringify(pendenciasFolha)}.`,
    `Divergências folha↔petição: ${JSON.stringify(divergencias)}.`,
    `Avisos da peça: ${JSON.stringify(conteudo.avisos)}.`,
    `Avisos da folha: ${JSON.stringify(avisosFolha)}.`,
    `Campos Anexo §6 vazios (prévia): ${JSON.stringify(pendenciasQuestionarioDoForm(form))}.`,
    `Campos §6 bloqueantes: ${JSON.stringify(pendenciasQBloq)}.`,
    `Avisos §6 / sem destino: ${JSON.stringify(avisosQ)}.`,
    `Resumo estruturado (campos): ${JSON.stringify({
      subsecao: dados.subsecaoJudiciariaUf,
      temNome: Boolean(dados.nome),
      temCpf: Boolean(dados.cpf),
      protocolo: dados.protocolo,
      der: dados.der,
      houveRecurso: dados.houveRecurso,
      valorCausa: conteudo.valorCausaFmt,
      variante33: dados.variante33,
      variante34: dados.variante34,
      perfilCompreensao: dados.perfilCompreensao,
      temEntrevista: Boolean(dados.entrevistaIntegral),
      temTeses: Boolean(dados.tesesIndividualizadas),
      temNotificacao: dados.temNotificacaoOrcamentaria,
      provasFolha: folha?.valores.provas || null,
      escritorioFaltantes: entrada.escritorio.faltantes,
      logoInjetada: Boolean(logoCab.logo_data_url),
    })}.`,
    'Responda somente com o JSON do relatório.',
  ].join('\n')

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  let texto = await chamarIaRelatorio(anthropic, userPayload, userId)
  let relatorio = extrairJsonRelatorio(texto)

  if (!relatorio) {
    texto = await chamarIaRelatorio(
      anthropic,
      `${userPayload}\n\nA resposta anterior não era JSON válido. Reenvie APENAS o JSON do schema.`,
      userId,
    )
    relatorio = extrairJsonRelatorio(texto)
  }

  if (!relatorio) {
    const det = montarRelatorioDeterministico({
      ...baseDeterministico,
      avisosExtras: [
        ...avisosQ,
        'IA não devolveu JSON válido — relatório determinístico.',
      ],
    })
    return Response.json({
      relatorio: mesclarAjustes(det, form),
      pendenciasFolha,
      divergencias,
      modeloFolhaDisponivel: modeloOk,
      avisos: det.avisos,
      semIa: true,
    })
  }

  const mergedRel: RelatorioConferenciaSeguroDefeso = mesclarAjustes(
    {
      ...relatorio,
      pendencias: [
        ...new Set([
          ...(relatorio.pendencias || []),
          ...pendenciasFolha,
          ...pendenciasQBloq,
        ]),
      ],
      divergencias_folha_peticao: [
        ...new Set([
          ...(relatorio.divergencias_folha_peticao || []),
          ...divergencias,
        ]),
      ],
      avisos: [
        ...new Set([
          ...(relatorio.avisos || []),
          ...avisosFolha,
          ...avisosQ,
        ]),
      ],
      sem_ia: false,
    },
    form,
  )

  return Response.json({
    relatorio: mergedRel,
    pendenciasFolha,
    divergencias,
    modeloFolhaDisponivel: modeloOk,
    avisos: mergedRel.avisos,
    semIa: false,
  })
}
