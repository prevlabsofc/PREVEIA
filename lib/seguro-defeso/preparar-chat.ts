/**
 * Preparação/validação Seguro-Defeso no chat (puro — sem I/O).
 * Parada única: falta algo → uma mensagem (Faltam / Vou assumir Não / Gerar);
 * «Gerar» aplica Não nos sim/não ausentes; sem cartão Confirmar.
 */

import {
  aplicarDefaultsSimNaoAusentes,
  CAMPOS_SIM_NAO_SEGURO_DEFESO,
  listarSimNaoAusentesSeguroDefeso,
  labelsSimNaoAusentes,
  mesclarPrioridadeMensagemSeguroDefeso,
  META_PARADA_OBRIGATORIOS_SD,
  META_PARADA_UNICA_SD,
} from '@/lib/seguro-defeso/normalizar-campos-chat'
import {
  formSeguroDefesoTemErros,
  validarFormularioSeguroDefeso,
  CAMPOS_DATA_SEGURO_DEFESO,
  CAMPOS_ANO_SEGURO_DEFESO,
} from '@/lib/seguro-defeso/validar'
import { calcularValorCausaDefeso } from '@/lib/seguro-defeso/valor-causa'
import { parseMoedaBr } from '@/lib/seguro-defeso/auto-preenchimento'

export type InputPrepararSeguroDefesoChat = {
  form_data?: Record<string, string | number | boolean | null> | null
  rascunho?: Record<string, string | number | boolean | null> | null
  /** Mensagem atual do usuário — sobrescreve cadastro/rascunho/form_data. */
  mensagem?: string | null
  /** Campos do cadastro do cliente (só preenche o que a mensagem não trouxe). */
  cadastro?: Record<string, string | number | boolean | null> | null
  cliente_id?: string | null
  cliente_nome?: string | null
}

export type FaltanteSeguroDefeso = { campo: string; label: string }

const SET_SIM_NAO = new Set<string>(CAMPOS_SIM_NAO_SEGURO_DEFESO)

/** Sim/não que a validação exige — parada única / «Gerar» (provas opcionais ficam de fora). */
const SIM_NAO_OBRIGATORIOS_CHAT = new Set([
  'houve_recurso',
  'tem_notificacao_orcamentaria',
])

function listarSimNaoAusentesParadaChat(form: Record<string, string>): string[] {
  return listarSimNaoAusentesSeguroDefeso(form).filter((k) =>
    SIM_NAO_OBRIGATORIOS_CHAT.has(k),
  )
}
const SET_DATA = new Set<string>(CAMPOS_DATA_SEGURO_DEFESO)
const SET_ANO = new Set<string>(CAMPOS_ANO_SEGURO_DEFESO)

const LABELS_FALTANTES: Record<string, string> = {
  nome: 'nome',
  nacionalidade: 'nacionalidade',
  estado_civil: 'estado civil',
  profissao: 'profissão',
  nascimento: 'nascimento (data completa DD/MM/AAAA)',
  rg: 'RG',
  cpf: 'CPF (000.000.000-00)',
  endereco_completo: 'endereço completo',
  subsecao_judiciaria: 'subseção judiciária/UF',
  protocolo: 'protocolo (número)',
  der: 'DER (data completa DD/MM/AAAA)',
  houve_recurso: 'houve recurso (sim/não)',
  numero_recurso: 'nº do recurso',
  data_recurso: 'data do recurso (DD/MM/AAAA)',
  data_decisao_recursal: 'data da decisão recursal (DD/MM/AAAA)',
  data_indeferimento: 'data do indeferimento (DD/MM/AAAA)',
  data_extrato_portal: 'data do extrato do Portal (DD/MM/AAAA)',
  periodos_beneficios_anteriores: 'períodos de benefícios anteriores',
  anos_domicilio_eleitoral: 'ano do domicílio eleitoral (AAAA)',
  anos_colonia: 'ano da colônia (AAAA)',
  anos_cei: 'ano do CEI (AAAA)',
  anos_rgp: 'ano do RGP (AAAA)',
  colonia: 'colônia',
  data_certificado_mpa: 'data do certificado MPA (DD/MM/AAAA)',
  data_cadunico: 'data do CadÚnico (DD/MM/AAAA)',
  data_cei: 'data do CEI (DD/MM/AAAA)',
  data_rgp: 'data do RGP (DD/MM/AAAA)',
  numero_rgp: 'nº do RGP',
  municipio_comunidade: 'município/comunidade',
  data_domicilio_eleitoral: 'data do domicílio eleitoral (DD/MM/AAAA)',
  variante_33: 'variante 3.3 (A ou B)',
  justificativa_33: 'justificativa 3.3',
  municipio_uf_eleitoral: 'município/UF eleitoral',
  nome_comunidade: 'nome da comunidade',
  variante_34: 'variante 3.4 (A ou B)',
  data_fim_vinculo: 'data fim do vínculo (DD/MM/AAAA)',
  data_retorno: 'data de retorno (DD/MM/AAAA)',
  tem_notificacao_orcamentaria: 'notificação orçamentária (sim/não)',
  data_notificacao_orcamentaria: 'data da notificação orçamentária (DD/MM/AAAA)',
  percentual_honorarios: 'percentual de honorários (ex.: 30)',
  entrevista_integral: 'entrevista integral (texto)',
  teses_individualizadas: 'teses individualizadas (texto)',
  sintese_respostas_favoraveis: 'síntese das respostas favoráveis (texto)',
  perfil_escolaridade: 'perfil de escolaridade (folha de rosto)',
  poderes_procuracao: 'poderes conforme procuração (folha de rosto)',
}

function labelFaltante(campo: string): string {
  const base = LABELS_FALTANTES[campo] || campo.replace(/_/g, ' ')
  if (LABELS_FALTANTES[campo]) return base
  if (SET_DATA.has(campo) && !/\(DD\/MM\/AAAA\)/.test(base)) {
    return `${base} (data completa DD/MM/AAAA)`
  }
  if (SET_ANO.has(campo) && !/\(AAAA\)/.test(base)) {
    return `${base} (AAAA)`
  }
  return base
}

/** Campos que ainda bloqueiam — sim/não sem resposta ficam de fora (parada / Gerar). */
export function listarFaltantesSeguroDefeso(
  erros: Record<string, string>,
): FaltanteSeguroDefeso[] {
  return Object.keys(erros)
    .filter((k) => erros[k] && !SET_SIM_NAO.has(k))
    .map((campo) => ({ campo, label: labelFaltante(campo) }))
}

/** Folha de rosto: sem esses campos o doc sai com [PENDENTE] — bloquear geração. */
export function faltantesFolhaRostoSeguroDefeso(
  form: Record<string, string>,
): FaltanteSeguroDefeso[] {
  const out: FaltanteSeguroDefeso[] = []
  if (!String(form.perfil_escolaridade || '').trim()) {
    out.push({
      campo: 'perfil_escolaridade',
      label: labelFaltante('perfil_escolaridade'),
    })
  }
  if (
    !String(form.poderes_procuracao || '').trim() &&
    !String(form.procuracao || '').trim()
  ) {
    out.push({
      campo: 'poderes_procuracao',
      label: labelFaltante('poderes_procuracao'),
    })
  }
  return out
}

function faltantesObrigatoriosLista(
  erros: Record<string, string>,
): FaltanteSeguroDefeso[] {
  const faltantes = listarFaltantesSeguroDefeso(erros)
  if (faltantes.length > 0) return faltantes
  if (!formSeguroDefesoTemErros(erros)) return []
  return Object.keys(erros)
    .filter((k) => erros[k] && !SET_SIM_NAO.has(k))
    .map((campo) => ({ campo, label: labelFaltante(campo) }))
}

function marcarMetaParada(
  form: Record<string, string>,
  faltantes: FaltanteSeguroDefeso[],
): void {
  form[META_PARADA_UNICA_SD] = '1'
  form[META_PARADA_OBRIGATORIOS_SD] = faltantes.map((f) => f.campo).join(',')
}

export function mensagemParadaUnicaSeguroDefeso(opts: {
  faltantes: FaltanteSeguroDefeso[]
  assumirNao: string[]
}): string {
  const linhas: string[] = []
  linhas.push('**Faltam (obrigatórios):**')
  if (opts.faltantes.length) {
    for (const f of opts.faltantes) {
      linhas.push(`• ${f.label}`)
    }
  } else {
    linhas.push('• (nenhum)')
  }
  if (opts.assumirNao.length) {
    linhas.push('')
    linhas.push('**Vou assumir como Não:**')
    for (const l of opts.assumirNao) {
      linhas.push(`• ${l}`)
    }
  }
  linhas.push('')
  linhas.push(
    'Se não for mandar mais nada, responda **Gerar** e eu gero agora.',
  )
  return linhas.join('\n')
}

export function mensagemBloqueioObrigatoriosSeguroDefeso(
  faltantes: FaltanteSeguroDefeso[],
): string {
  const lista = faltantes.map((f) => `• ${f.label}`).join('\n')
  return (
    `Ainda não dá para gerar — faltam dados obrigatórios:\n${lista}\n` +
    'Envie os campos acima (não invento valores).'
  )
}

export function resumoCurtoSeguroDefeso(form: Record<string, string>): {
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

export type PreparacaoSeguroDefesoChat =
  | {
      status: 'parada'
      mensagem: string
      faltantes: FaltanteSeguroDefeso[]
      assumirNao: string[]
      rascunho: Record<string, string>
    }
  | {
      status: 'bloqueio_obrigatorios'
      mensagem: string
      faltantes: FaltanteSeguroDefeso[]
      rascunho: Record<string, string>
    }
  | {
      status: 'pronto'
      form: Record<string, string>
      resumo: { nome: string; der: string; valor: string }
      assumidos: string[]
    }

export type OpcoesPrepararSeguroDefesoChat = {
  pedidoGerar?: boolean
}

/**
 * Mescla campos, parada única ou geração.
 */
export function prepararGeracaoSeguroDefesoChat(
  input: InputPrepararSeguroDefesoChat,
  opts?: OpcoesPrepararSeguroDefesoChat,
): PreparacaoSeguroDefesoChat {
  const merged = mesclarPrioridadeMensagemSeguroDefeso({
    mensagem: input.mensagem,
    form_data: input.form_data,
    rascunho: input.rascunho,
    cadastro: input.cadastro,
  })

  if (input.cliente_nome && !merged.nome) {
    merged.nome = String(input.cliente_nome).trim()
  }
  // Nacionalidade neutra só se gênero ainda desconhecido; com nascido/nascida flexiona.
  if (!merged.nacionalidade) {
    if (merged.nascido_a === 'nascido') merged.nacionalidade = 'brasileiro'
    else if (merged.nascido_a === 'nascida') merged.nacionalidade = 'brasileira'
    else merged.nacionalidade = 'brasileiro(a)'
  } else if (
    merged.nacionalidade === 'brasileiro(a)' ||
    merged.nacionalidade === 'brasileiro' ||
    merged.nacionalidade === 'brasileira'
  ) {
    if (merged.nascido_a === 'nascido') merged.nacionalidade = 'brasileiro'
    else if (merged.nascido_a === 'nascida') merged.nacionalidade = 'brasileira'
  }
  if (
    merged.nascido_a === 'nascido' &&
    /pescador\(a\)|pescador\/a/i.test(merged.profissao || '')
  ) {
    merged.profissao = String(merged.profissao).replace(
      /pescador\(a\)|pescador\/a/gi,
      'pescador',
    )
  } else if (
    merged.nascido_a === 'nascida' &&
    /pescador\(a\)|pescador\/a|pescador\b/i.test(merged.profissao || '')
  ) {
    merged.profissao = String(merged.profissao)
      .replace(/pescador\(a\)|pescador\/a/gi, 'pescadora')
      .replace(/\bpescador\b/gi, 'pescadora')
  }
  if (!merged.percentual_honorarios) merged.percentual_honorarios = '30'

  const paradaFeita = merged[META_PARADA_UNICA_SD] === '1'
  const pedidoGerar = Boolean(opts?.pedidoGerar)

  const simNaoAusentes = listarSimNaoAusentesParadaChat(merged)
  const assumirNao = labelsSimNaoAusentes(simNaoAusentes)

  const erros = validarFormularioSeguroDefeso(merged)
  const faltantes = [
    ...faltantesObrigatoriosLista(erros),
    ...faltantesFolhaRostoSeguroDefeso(merged),
  ]

  const tudoPreenchido =
    faltantes.length === 0 && simNaoAusentes.length === 0

  if (tudoPreenchido) {
    return {
      status: 'pronto',
      form: merged,
      resumo: resumoCurtoSeguroDefeso(merged),
      assumidos: [],
    }
  }

  if (pedidoGerar) {
    const assumidos = aplicarDefaultsSimNaoAusentes(merged)
    const errosDepois = validarFormularioSeguroDefeso(merged)
    const faltDepois = [
      ...faltantesObrigatoriosLista(errosDepois),
      ...faltantesFolhaRostoSeguroDefeso(merged),
    ]
    if (faltDepois.length > 0) {
      merged[META_PARADA_OBRIGATORIOS_SD] = faltDepois
        .map((f) => f.campo)
        .join(',')
      return {
        status: 'bloqueio_obrigatorios',
        mensagem: mensagemBloqueioObrigatoriosSeguroDefeso(faltDepois),
        faltantes: faltDepois,
        rascunho: merged,
      }
    }
    return {
      status: 'pronto',
      form: merged,
      resumo: resumoCurtoSeguroDefeso(merged),
      assumidos,
    }
  }

  if (paradaFeita && faltantes.length === 0) {
    const assumidos = aplicarDefaultsSimNaoAusentes(merged)
    return {
      status: 'pronto',
      form: merged,
      resumo: resumoCurtoSeguroDefeso(merged),
      assumidos,
    }
  }

  const rascunhoParada = { ...merged }
  marcarMetaParada(rascunhoParada, faltantes)
  return {
    status: 'parada',
    mensagem: mensagemParadaUnicaSeguroDefeso({ faltantes, assumirNao }),
    faltantes,
    assumirNao,
    rascunho: rascunhoParada,
  }
}

export function resumoConfirmacaoSeguroDefeso(
  input: InputPrepararSeguroDefesoChat,
): string {
  const prep = prepararGeracaoSeguroDefesoChat(input)
  if (prep.status === 'parada' || prep.status === 'bloqueio_obrigatorios') {
    return 'Gerar petição de Seguro-Defeso? (ainda podem faltar dados)'
  }
  const { nome, der, valor } = prep.resumo
  return `Gerar Seguro-Defeso para ${nome} (DER ${der}; valor ${valor})?`
}