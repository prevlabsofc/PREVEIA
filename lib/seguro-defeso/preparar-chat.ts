/**
 * Preparação/validação Seguro-Defeso no chat (puro — sem I/O).
 * Parada única: falta algo → uma mensagem (Faltam / Vou assumir Não / Gerar);
 * «Gerar» aplica Não nos sim/não ausentes e gera com [COMPLETAR] nos
 * obrigatórios vazios; sem cartão Confirmar e sem repetir a lista.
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
import {
  labelCampoFormularioSd,
  opcoesCampoFormularioSd,
} from '@/lib/seguro-defeso/schema-chat'
import {
  CHAVE_FORM_POSICAO_FOLHA,
  POSICAO_FOLHA_PADRAO,
  normalizarPosicaoFolha,
} from '@/lib/folha-rosto/posicao'
import { posicaoDoTextoChat } from '@/lib/folha-rosto/preferencia'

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

export type FaltanteSeguroDefeso = {
  campo: string
  label: string
  /** Opções/exemplos do esquema do formulário. */
  opcoes?: string[]
}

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

function faltanteDeCampo(campo: string): FaltanteSeguroDefeso {
  let label = labelCampoFormularioSd(campo)
  if (SET_DATA.has(campo) && !/\(DD\/MM\/AAAA\)/.test(label)) {
    label = `${label} (DD/MM/AAAA)`
  } else if (SET_ANO.has(campo) && !/\(AAAA\)/.test(label)) {
    label = `${label} (AAAA)`
  }
  const opcoes = opcoesCampoFormularioSd(campo)
  return opcoes.length ? { campo, label, opcoes } : { campo, label }
}

/** Campos que ainda bloqueiam — sim/não sem resposta ficam de fora (parada / Gerar). */
export function listarFaltantesSeguroDefeso(
  erros: Record<string, string>,
): FaltanteSeguroDefeso[] {
  return Object.keys(erros)
    .filter((k) => erros[k] && !SET_SIM_NAO.has(k))
    .map((campo) => faltanteDeCampo(campo))
}

/** Folha de rosto: sem esses campos o doc sai com [PENDENTE] — bloquear geração. */
export function faltantesFolhaRostoSeguroDefeso(
  form: Record<string, string>,
): FaltanteSeguroDefeso[] {
  const out: FaltanteSeguroDefeso[] = []
  if (!String(form.perfil_escolaridade || '').trim()) {
    out.push(faltanteDeCampo('perfil_escolaridade'))
  }
  if (
    !String(form.poderes_procuracao || '').trim() &&
    !String(form.procuracao || '').trim()
  ) {
    out.push(faltanteDeCampo('poderes_procuracao'))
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
    .map((campo) => faltanteDeCampo(campo))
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
      const op =
        f.opcoes && f.opcoes.length
          ? ` — opções: ${f.opcoes.join('; ')}`
          : ''
      linhas.push(`• ${f.label}${op}`)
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
  if (opts.faltantes.length) {
    linhas.push('Responda com esses dados e eu gero.')
  } else {
    linhas.push(
      'Se não for mandar mais nada, responda **Gerar** e eu gero agora.',
    )
  }
  return linhas.join('\n')
}

export function mensagemBloqueioObrigatoriosSeguroDefeso(
  faltantes: FaltanteSeguroDefeso[],
): string {
  const lista = faltantes
    .map((f) => {
      const op =
        f.opcoes && f.opcoes.length
          ? ` — opções: ${f.opcoes.join('; ')}`
          : ''
      return `• ${f.label}${op}`
    })
    .join('\n')
  return (
    `Ainda não dá para gerar — faltam dados obrigatórios:\n${lista}\n` +
    'Responda com esses dados e eu gero.'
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
      /** true se ainda não escolheu capa vs separada — UI mostra chips. */
      perguntarFolha: boolean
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

  const posicaoMsg = posicaoDoTextoChat(String(input.mensagem || ''))
  if (posicaoMsg) {
    merged[CHAVE_FORM_POSICAO_FOLHA] = posicaoMsg
  } else if (String(merged[CHAVE_FORM_POSICAO_FOLHA] || '').trim()) {
    merged[CHAVE_FORM_POSICAO_FOLHA] = normalizarPosicaoFolha(
      merged[CHAVE_FORM_POSICAO_FOLHA],
    )
  }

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
    if (!String(merged[CHAVE_FORM_POSICAO_FOLHA] || '').trim()) {
      merged[CHAVE_FORM_POSICAO_FOLHA] = POSICAO_FOLHA_PADRAO
    }
    return {
      status: 'pronto',
      form: merged,
      resumo: resumoCurtoSeguroDefeso(merged),
      assumidos: [],
    }
  }

  if (pedidoGerar) {
    // Gera imediatamente: sim/não ausentes → Não; obrigatórios vazios
    // viram [COMPLETAR]/[PENDENTE] na matriz — sem nova confirmação.
    const assumidos = aplicarDefaultsSimNaoAusentes(merged)
    if (!String(merged[CHAVE_FORM_POSICAO_FOLHA] || '').trim()) {
      merged[CHAVE_FORM_POSICAO_FOLHA] = POSICAO_FOLHA_PADRAO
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
  const perguntarFolha = !String(merged[CHAVE_FORM_POSICAO_FOLHA] || '').trim()
  return {
    status: 'parada',
    mensagem: mensagemParadaUnicaSeguroDefeso({ faltantes, assumirNao }),
    faltantes,
    assumirNao,
    rascunho: rascunhoParada,
    perguntarFolha,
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