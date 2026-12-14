import 'server-only'

/**
 * Gera petição Seguro-Defeso pelo chat — mesmo motor do formulário (matriz V3).
 * A IA só extrai campos; não redige texto jurídico.
 */

import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import {
  avisoDadosTesteSeguroDefeso,
  faltamFigurasSeguroDefeso,
  mesclarCamposSeguroDefeso,
} from '@/lib/seguro-defeso/normalizar-campos-chat'
import {
  tituloDocumentoSeguroDefeso,
} from '@/lib/seguro-defeso/nomes'
import {
  formSeguroDefesoTemErros,
  validarFormularioSeguroDefeso,
} from '@/lib/seguro-defeso/validar'
import { calcularValorCausaDefeso } from '@/lib/seguro-defeso/valor-causa'
import { parseMoedaBr } from '@/lib/seguro-defeso/auto-preenchimento'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import { chamarGerarDocumento } from '@/lib/chat-acoes/peticoes/api'

export type InputGerarPeticaoSeguroDefeso = {
  form_data?: Record<string, string | number | boolean | null> | null
  rascunho?: Record<string, string | number | boolean | null> | null
  cliente_id?: string | null
  cliente_nome?: string | null
}

export type FaltanteSeguroDefeso = { campo: string; label: string }

const LABELS_FALTANTES: Record<string, string> = {
  nome: 'nome',
  nacionalidade: 'nacionalidade',
  estado_civil: 'estado civil',
  profissao: 'profissão',
  nascimento: 'nascimento',
  rg: 'RG',
  cpf: 'CPF',
  endereco_completo: 'endereço completo',
  subsecao_judiciaria: 'subseção judiciária/UF',
  protocolo: 'protocolo',
  der: 'DER',
  houve_recurso: 'houve recurso (sim/não)',
  numero_recurso: 'nº do recurso',
  data_recurso: 'data do recurso',
  data_decisao_recursal: 'data da decisão recursal',
  data_indeferimento: 'data do indeferimento',
  data_extrato_portal: 'data do extrato do Portal',
  periodos_beneficios_anteriores: 'períodos de benefícios anteriores',
  anos_domicilio_eleitoral: 'ano do domicílio eleitoral',
  anos_colonia: 'ano da colônia',
  anos_cei: 'ano do CEI',
  anos_rgp: 'ano do RGP',
  colonia: 'colônia',
  data_certificado_mpa: 'data do certificado MPA',
  data_cadunico: 'data do CadÚnico',
  data_cei: 'data do CEI',
  data_rgp: 'data do RGP',
  numero_rgp: 'nº do RGP',
  municipio_comunidade: 'município/comunidade',
  data_domicilio_eleitoral: 'data do domicílio eleitoral',
  variante_33: 'variante 3.3 (A/B)',
  justificativa_33: 'justificativa 3.3',
  municipio_uf_eleitoral: 'município/UF eleitoral',
  nome_comunidade: 'nome da comunidade',
  variante_34: 'variante 3.4 (A/B)',
  data_fim_vinculo: 'data fim do vínculo',
  data_retorno: 'data de retorno',
  tem_notificacao_orcamentaria: 'notificação orçamentária (sim/não)',
  data_notificacao_orcamentaria: 'data da notificação orçamentária',
  percentual_honorarios: 'percentual de honorários',
  entrevista_integral: 'entrevista integral',
  teses_individualizadas: 'teses individualizadas',
  sintese_respostas_favoraveis: 'síntese das respostas favoráveis',
}

function recordParaString(
  raw: Record<string, string | number | boolean | null> | null | undefined,
): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw) return out
  for (const [k, v] of Object.entries(raw)) {
    if (v == null) continue
    if (typeof v === 'boolean') out[k] = v ? 'sim' : 'nao'
    else out[k] = String(v)
  }
  return out
}

function listarFaltantes(
  erros: Record<string, string>,
): FaltanteSeguroDefeso[] {
  return Object.keys(erros)
    .filter((k) => erros[k])
    .map((campo) => ({
      campo,
      label: LABELS_FALTANTES[campo] || campo.replace(/_/g, ' '),
    }))
}

function resumoConfirmacaoCurto(form: Record<string, string>): {
  nome: string
  der: string
  valor: string
} {
  const jaRecebido = parseMoedaBr(form.valor_ja_recebido || '') ?? 0
  const causa = calcularValorCausaDefeso({ valorJaRecebido: jaRecebido })
  return {
    nome: String(form.nome || '').trim() || '—',
    der: String(form.der || '').trim() || '—',
    valor: `${causa.parcelas} x ${causa.valorParcelaFmt} = ${causa.saldoFmt}`,
  }
}

export async function gerarPeticaoSeguroDefesoPeloChat(
  supabase: ChatAcoesSupabase,
  opts: {
    input: InputGerarPeticaoSeguroDefeso
    conversationId?: string | null
  },
): Promise<
  | {
      ok: true
      status: 'faltando'
      mensagem: string
      faltantes: FaltanteSeguroDefeso[]
      rascunho: Record<string, string>
    }
  | {
      ok: true
      status: 'gerado'
      documentId: string | null
      title: string
      agentType: string
      formData: Record<string, string>
      texto: string
      resumo: { nome: string; der: string; valor: string }
      avisoTeste: string | null
      avisoFiguras: string | null
      mensagem: string
      hrefResultado: string
    }
  | { ok: false; codigo: 'validacao' | 'erro'; mensagem: string }
> {
  const merged = mesclarCamposSeguroDefeso(
    {},
    {
      ...recordParaString(opts.input.rascunho),
      ...recordParaString(opts.input.form_data),
    },
  )

  if (opts.input.cliente_nome && !merged.nome) {
    merged.nome = String(opts.input.cliente_nome).trim()
  }
  if (!merged.nacionalidade) merged.nacionalidade = 'brasileiro(a)'
  if (!merged.percentual_honorarios) merged.percentual_honorarios = '30'

  const erros = validarFormularioSeguroDefeso(merged)
  if (formSeguroDefesoTemErros(erros)) {
    const faltantes = listarFaltantes(erros)
    const lista = faltantes.map((f) => `• ${f.label}`).join('\n')
    return {
      ok: true,
      status: 'faltando',
      mensagem: `Para gerar a petição de Seguro-Defeso, ainda falta:\n${lista}`,
      faltantes,
      rascunho: merged,
    }
  }

  const gerado = await chamarGerarDocumento({
    supabase,
    body: {
      agentType: AGENT_SEGURO_DEFESO,
      formData: merged,
      clientId: opts.input.cliente_id?.trim() || null,
      clientName:
        opts.input.cliente_nome?.trim() || merged.nome?.trim() || null,
      usarMemoria: false,
      ignorarAvisos: true,
      cienciaAlertas: true,
    },
  })

  if (!gerado.ok) {
    return { ok: false, codigo: 'erro', mensagem: gerado.mensagem }
  }

  const title =
    gerado.title || tituloDocumentoSeguroDefeso(merged.nome || 'Cliente')
  const resumo = resumoConfirmacaoCurto(merged)
  const avisoTeste = avisoDadosTesteSeguroDefeso(merged)
  const avisoFiguras = faltamFigurasSeguroDefeso(merged)
    ? 'Gerada sem as Figuras 01 e 02 — você pode anexá-las depois.'
    : null

  const documentId = gerado.documentId
  const hrefResultado = documentId
    ? `/gerar-peca?tab=fluxos&agent=${AGENT_SEGURO_DEFESO}&resultado=${encodeURIComponent(documentId)}`
    : `/gerar-peca?tab=fluxos&agent=${AGENT_SEGURO_DEFESO}`

  const linhas = [
    `Entendi: ${resumo.nome}; DER ${resumo.der}; valor ${resumo.valor}.`,
    `Petição e folha de rosto prontas${documentId ? ' e salvas em Meus documentos' : ''}.`,
  ]
  if (avisoTeste) linhas.push(avisoTeste)
  if (avisoFiguras) linhas.push(avisoFiguras)

  return {
    ok: true,
    status: 'gerado',
    documentId,
    title,
    agentType: AGENT_SEGURO_DEFESO,
    formData: merged,
    texto: gerado.texto,
    resumo,
    avisoTeste,
    avisoFiguras,
    mensagem: linhas.join('\n'),
    hrefResultado,
  }
}
