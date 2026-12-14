/**
 * Relatório de Conferência Jurídica e Documental (interno).
 * Usa Anexo V2 como system prompt. NÃO inclui dados de cliente em logs.
 * Saída: JSON estruturado (6 pontos + classificação). Retry 1x se JSON inválido.
 */

import Anthropic from '@anthropic-ai/sdk'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { MODELO_AUX } from '@/lib/ia/modelos'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import {
  dadosSeguroDefesoDoForm,
  montarConteudoSeguroDefeso,
} from '@/lib/seguro-defeso'
import { INSTRUCOES_IA_SEGURO_DEFESO_V2 } from '@/lib/seguro-defeso/instrucoes-ia'
import {
  SCHEMA_RELATORIO_CONFERENCIA_HINT,
  extrairJsonRelatorio,
  type RelatorioConferenciaSeguroDefeso,
} from '@/lib/seguro-defeso/relatorio-conferencia'
import {
  gerarFolhaRostoDocx,
  modeloFolhaRostoDisponivel,
} from '@/lib/seguro-defeso/folha-rosto'
import { montarEntradaFolhaRosto } from '@/lib/seguro-defeso/folha-rosto-entrada'
import { createAdminClient } from '@/lib/supabase/admin'
import { mesclarAdvogadoComEscritorio } from '@/lib/escritorio'

export const runtime = 'nodejs'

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

  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json(
      { error: 'ANTHROPIC_API_KEY não configurada' },
      { status: 500 },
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

  const modeloOk = modeloFolhaRostoDisponivel()
  const folha = modeloOk ? gerarFolhaRostoDocx(entrada) : null
  const pendenciasFolha = folha?.valores.pendencias || [
    'Modelo oficial de folha de rosto não disponível',
  ]
  const divergencias = folha?.divergencias || []

  const userPayload = [
    'Conferência interna Seguro-Defeso (sem protocolo automático).',
    `Modelo folha disponível: ${modeloOk ? 'sim' : 'não'}.`,
    `Pendências da folha: ${JSON.stringify(pendenciasFolha)}.`,
    `Divergências folha↔petição: ${JSON.stringify(divergencias)}.`,
    `Avisos da peça: ${JSON.stringify(conteudo.avisos)}.`,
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
    return Response.json(
      {
        error:
          'Não foi possível obter o Relatório de Conferência em JSON válido. Tente novamente.',
      },
      { status: 502 },
    )
  }

  const mergedRel: RelatorioConferenciaSeguroDefeso = {
    ...relatorio,
    pendencias: [
      ...new Set([...(relatorio.pendencias || []), ...pendenciasFolha]),
    ],
    divergencias_folha_peticao: [
      ...new Set([
        ...(relatorio.divergencias_folha_peticao || []),
        ...divergencias,
      ]),
    ],
  }

  return Response.json({
    relatorio: mergedRel,
    pendenciasFolha,
    divergencias,
    modeloFolhaDisponivel: modeloOk,
  })
}
