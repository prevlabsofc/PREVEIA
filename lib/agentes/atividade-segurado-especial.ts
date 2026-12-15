/**
 * Atividade do segurado especial (Agricultor / Pescador artesanal).
 *
 * Substitui o antigo seletor "Modelo da petição" (sm-rural-carencia, sm-rural-prova,
 * sm-rural-vinculo, sm-pescadora). A origem da decisão de teses/provas passa a ser:
 *   - atividade_segurado_especial (ou profissão)
 *   - motivo_inss (carência / falta de prova / outro)
 *   - trabalho_fora_atividade_rural (vínculo urbano antigo)
 *
 * Mapeamento cenário → blocos (mantido; só muda a ORIGEM):
 *   | Antes (modelo id)     | Agora (campos)                                      | Blocos             |
 *   |-----------------------|-----------------------------------------------------|--------------------|
 *   | sm-rural-carencia     | motivo_inss = carência                              | tese_carencia      |
 *   | sm-rural-prova        | motivo_inss = falta de prova                        | tese_falta_prova   |
 *   | sm-rural-vinculo      | trabalho_fora = Sim (+ período/atividade)           | vinculo_urbano     |
 *   | sm-pescadora          | atividade = pescador                                | pesca + provas     |
 *   | (rural genérico)      | atividade = agricultor                              | lavoura + provas   |
 */

import { motivoIndeferimentoEhCarencia } from '@/lib/peticoes/referencias-legais-sm'
import { PROVAS_OPCOES_SM_RURAL } from '@/lib/peticoes/provas-rurais-sm'
import { normalizarSexoParteAutora } from '@/lib/peticao-sm-rural'

/** Campo canônico no formData. */
export const CAMPO_ATIVIDADE_SEGURADO_ESPECIAL = 'atividade_segurado_especial'

export const TITULO_SECAO_ATIVIDADE_SEGURADO =
  'Atividade do segurado especial'

export const LABEL_ATIVIDADE_SEGURADO = 'Qual a atividade?'

export type AtividadeSeguradoEspecial = 'agricultor' | 'pescador'

export const ATIVIDADES_SEGURADO_ESPECIAL: readonly AtividadeSeguradoEspecial[] =
  ['agricultor', 'pescador'] as const

/** Agentes de peça rural / segurado especial (exceto Seguro-Defeso). */
export const AGENTES_SEGURADO_ESPECIAL_RURAL: readonly string[] = [
  'salario-maternidade-rural',
  'apos-idade-rural-mulher',
  'apos-idade-rural-homem',
  'apos-rural-pescador',
  'apos-rural-garimpeiro',
  'pensao-morte-rural',
]

export function isAgenteSeguradoEspecialRural(agentKey: string): boolean {
  return AGENTES_SEGURADO_ESPECIAL_RURAL.includes(agentKey)
}

/** Ids legados do seletor "Modelo da petição" (SM rural). */
export const MODELOS_LEGADOS_SM_RURAL = {
  carencia: 'sm-rural-carencia',
  prova: 'sm-rural-prova',
  vinculo: 'sm-rural-vinculo',
  pescadora: 'sm-pescadora',
} as const

export type BlocoTeseSeguradoEspecial =
  | 'tese_carencia'
  | 'tese_falta_prova'
  | 'vinculo_urbano'
  | 'pesca'
  | 'lavoura'

export type CenarioTeseSeguradoEspecial = {
  atividade: AtividadeSeguradoEspecial
  blocos: BlocoTeseSeguradoEspecial[]
  /** Motivo normalizado para UI/migração. */
  motivoKind: 'carencia' | 'falta_prova' | 'outro' | ''
  trabalhoForaUrbano: boolean
}

export function labelAtividadeSegurado(
  atividade: AtividadeSeguradoEspecial | '' | null | undefined,
  sexoRaw?: string | null,
): string {
  const chave = atividade === 'pescador' ? 'pescador' : atividade === 'agricultor' ? 'agricultor' : ''
  if (!chave) return ''
  const sexo = normalizarSexoParteAutora(sexoRaw)
  if (chave === 'pescador') {
    if (sexo === 'feminino') return 'Pescadora artesanal'
    if (sexo === 'masculino') return 'Pescador artesanal'
    return 'Pescador(a) artesanal'
  }
  if (sexo === 'feminino') return 'Agricultora'
  if (sexo === 'masculino') return 'Agricultor'
  return 'Agricultor(a)'
}

export function rotuloBotaoAtividade(
  atividade: AtividadeSeguradoEspecial,
): string {
  return atividade === 'pescador' ? 'Pescador(a) artesanal' : 'Agricultor(a)'
}

/** Infere agricultor|pescador a partir de texto livre (chat / profissão). */
export function deduzirAtividadeDeTexto(
  texto: string | null | undefined,
): AtividadeSeguradoEspecial | null {
  const t = String(texto || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
  if (!t.trim()) return null
  if (
    /\bpescador/.test(t) ||
    /\bpescadora/.test(t) ||
    /\bpesca\b/.test(t) ||
    /\bpeixe/.test(t) ||
    /\brio\b/.test(t) ||
    /\bribeirinh/.test(t) ||
    /\brgp\b/.test(t) ||
    /\bcolonia\b/.test(t) ||
    /\bdefeso\b/.test(t)
  ) {
    return 'pescador'
  }
  if (
    /\bagricultor/.test(t) ||
    /\bagricultora/.test(t) ||
    /\blavoura/.test(t) ||
    /\blavrador/.test(t) ||
    /\broca\b/.test(t) ||
    /\bsitio\b/.test(t) ||
    /\bfazenda\b/.test(t) ||
    /\bcultivo/.test(t) ||
    /\brural\b/.test(t)
  ) {
    return 'agricultor'
  }
  return null
}

export function lerAtividadeSeguradoEspecial(
  form: Record<string, unknown> | null | undefined,
): AtividadeSeguradoEspecial | '' {
  if (!form) return ''
  const raw = String(
    form[CAMPO_ATIVIDADE_SEGURADO_ESPECIAL] || '',
  )
    .trim()
    .toLowerCase()
  if (raw === 'pescador' || raw === 'agricultor') return raw
  const prof = String(
    form.profession || form.profissao || form.atividade || form.ocupacao || '',
  )
  return deduzirAtividadeDeTexto(prof) || ''
}

/** Resposta "Sim" em trabalho fora da atividade rural → vínculo urbano. */
export function trabalhoForaIndicaVinculoUrbano(
  valor: string | null | undefined,
): boolean {
  const t = String(valor || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
  if (!t) return false
  if (/^(nao|n|nunca)/.test(t)) return false
  if (/^sim\b/.test(t)) return true
  // Texto narrativo: "sim, de 2018 a 2020 como…"
  if (/\bsim\b/.test(t) && !/\bnao\b/.test(t.slice(0, 12))) return true
  // Período urbano sem "não" explícito no início
  if (
    /\b(urbano|empregad|carteira|clt|comercio|loja|empresa|fabri)/.test(t) &&
    !/^(nao|n)\b/.test(t)
  ) {
    return true
  }
  return false
}

export function motivoIndeferimentoEhFaltaDeProva(
  motivo: string | null | undefined,
): boolean {
  const raw = String(motivo || '').trim()
  if (!raw) return false
  const m = raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
  if (motivoIndeferimentoEhCarencia(raw)) return false
  return (
    /\bfalta\s+de\s+prova/.test(m) ||
    /\binsuficien\w*\s+de\s+prova/.test(m) ||
    /\bausencia\s+de\s+prova/.test(m) ||
    /\bprova\s+material/.test(m) ||
    /\binicio\s+de\s+prova/.test(m) ||
    /\bnao\s+comprov/.test(m) ||
    /\bdocumenta/.test(m)
  )
}

/**
 * Decide blocos de tese a partir dos campos (não do seletor de modelo).
 * Documenta o mapeamento legado → campos no cabeçalho do arquivo.
 */
export function resolverCenarioTeseSeguradoEspecial(
  form: Record<string, unknown> | null | undefined,
): CenarioTeseSeguradoEspecial {
  const atividade = lerAtividadeSeguradoEspecial(form) || 'agricultor'
  const motivo = String(
    (form && (form.motivo_inss || form.motivo_indeferimento)) || '',
  )
  const trabalhoFora = String(
    (form &&
      (form.trabalho_fora_atividade_rural || form.local_atividade)) ||
      '',
  )
  const carencia = motivoIndeferimentoEhCarencia(motivo)
  const faltaProva = motivoIndeferimentoEhFaltaDeProva(motivo)
  const vinculo = trabalhoForaIndicaVinculoUrbano(trabalhoFora)

  const blocos: BlocoTeseSeguradoEspecial[] = []
  if (carencia) blocos.push('tese_carencia')
  if (faltaProva) blocos.push('tese_falta_prova')
  if (vinculo) blocos.push('vinculo_urbano')
  if (atividade === 'pescador') blocos.push('pesca')
  else blocos.push('lavoura')

  let motivoKind: CenarioTeseSeguradoEspecial['motivoKind'] = ''
  if (carencia) motivoKind = 'carencia'
  else if (faltaProva) motivoKind = 'falta_prova'
  else if (motivo.trim()) motivoKind = 'outro'

  return {
    atividade,
    blocos,
    motivoKind,
    trabalhoForaUrbano: vinculo,
  }
}

/** Textos de contexto legados (antes vinham do MODELOS_PETICAO). */
export function descricaoContextoPorBloco(
  bloco: BlocoTeseSeguradoEspecial,
): string {
  switch (bloco) {
    case 'tese_carencia':
      return 'A parte autora é segurada especial em regime de economia familiar. O benefício foi indeferido pelo INSS por falta de carência. O STF nas ADIs 2110 e 2111 (28/03/2024) declarou inconstitucional tal exigência.'
    case 'tese_falta_prova':
      return 'A parte autora exerce atividade rural em economia familiar. O INSS indeferiu por insuficiência de prova material. Há documentos em nome de familiares que constituem início de prova idôneo conforme TNU Súmula 41 e prova testemunhal disponível.'
    case 'vinculo_urbano':
      return 'A parte autora teve vínculo urbano no passado, mas encerrou e retornou à atividade rural. Documentação comprova o retorno e a ausência de vínculo urbano no período relevante.'
    case 'pesca':
      return 'A parte autora é pescadora/pescador artesanal enquadrada(o) como segurada(o) especial nos termos do art. 11, VII, da Lei 8.213/91. Exerce a pesca em regime familiar sem empregados. Possui registro em colônia de pescadores e/ou licença de pesca (RGP), quando informados.'
    case 'lavoura':
      return 'A parte autora exerce atividade rural (lavoura) em regime de economia familiar, sem empregados.'
  }
}

/** Instruções injetáveis no system prompt (além da tese de carência já existente). */
export function blocoPromptTesesSeguradoEspecial(
  cenario: CenarioTeseSeguradoEspecial,
): string {
  const linhas: string[] = [
    'CENÁRIO DE TESES (deduzido dos campos — NÃO há seletor de modelo/cenário):',
    `- Atividade: ${cenario.atividade === 'pescador' ? 'pescador(a) artesanal' : 'agricultor(a)'}.`,
    `- Blocos ativos: ${cenario.blocos.join(', ')}.`,
  ]
  if (cenario.blocos.includes('tese_falta_prova')) {
    linhas.push(
      '- TESE FALTA DE PROVA: ataque a insuficiência de prova material; invoque início de prova (TNU Súmula 41) + testemunhal; NÃO invente documentos não anexados.',
    )
  }
  if (cenario.blocos.includes('vinculo_urbano')) {
    linhas.push(
      '- VÍNCULO URBANO ANTIGO: destaque o encerramento do vínculo urbano e o retorno à atividade rural; o INSS não pode tratar vínculo antigo como óbice se cessado no período de carência/qualidade.',
    )
  }
  if (cenario.blocos.includes('pesca')) {
    linhas.push(
      '- PESCA: use enquadramento art. 11, VII, Lei 8.213/91; cite RGP, colônia, defeso e provas típicas de pesca SOMENTE se informados nas fontes; linguagem pescadora/pescador conforme sexo.',
    )
  }
  if (cenario.blocos.includes('lavoura')) {
    linhas.push(
      '- LAVOURA: foque em cultivo/roça em economia familiar; provas típicas de atividade agrícola (ITR/INCRA, sindicato, notas de venda, fotos agrícolas) só se anexadas.',
    )
  }
  return `\n${linhas.join('\n')}\n`
}

export const PROVAS_OPCOES_PESCA_SE: readonly string[] = [
  'Registro Geral da Pesca (RGP) / licença de pesca',
  'Comprovante de matrícula em colônia de pescadores',
  'Certidão ou declaração da colônia de pescadores',
  'CadÚnico com endereço rural / ribeirinho',
  'Espelho ou Relatório do Bolsa Família com endereço rural',
  'Autodeclaração de segurado especial (art. 38-B, §2º, Lei 8.213/91)',
  'Comprovante de Seguro-Defeso (quando houver)',
  'Fotos de atividade pesqueira',
  'Notas de venda de pescado',
  'Testemunhas disponíveis',
]

export function provasOpcoesPorAtividade(
  atividade: AtividadeSeguradoEspecial | '' | null | undefined,
): string[] {
  if (atividade === 'pescador') return [...PROVAS_OPCOES_PESCA_SE]
  return [...PROVAS_OPCOES_SM_RURAL]
}

export type MigracaoModeloLegado = {
  atividade: AtividadeSeguradoEspecial
  motivo_inss?: string
  trabalho_fora_atividade_rural?: string
  limparModeloId: boolean
}

/**
 * Converte rascunhos com _modelo_id antigo (4 opções SM rural).
 * Pescadora → atividade pescador; demais → agricultor + motivo/vínculo pré-preenchidos.
 */
export function migrarModeloLegadoSmRural(
  form: Record<string, unknown> | null | undefined,
): MigracaoModeloLegado | null {
  if (!form) return null
  const id = String(form._modelo_id || '').trim()
  if (!id) return null
  if (id === MODELOS_LEGADOS_SM_RURAL.pescadora) {
    return { atividade: 'pescador', limparModeloId: true }
  }
  if (id === MODELOS_LEGADOS_SM_RURAL.carencia) {
    return {
      atividade: 'agricultor',
      motivo_inss:
        String(form.motivo_inss || form.motivo_indeferimento || '').trim() ||
        'Falta de carência',
      limparModeloId: true,
    }
  }
  if (id === MODELOS_LEGADOS_SM_RURAL.prova) {
    return {
      atividade: 'agricultor',
      motivo_inss:
        String(form.motivo_inss || form.motivo_indeferimento || '').trim() ||
        'Falta de prova / insuficiência de prova material',
      limparModeloId: true,
    }
  }
  if (id === MODELOS_LEGADOS_SM_RURAL.vinculo) {
    return {
      atividade: 'agricultor',
      trabalho_fora_atividade_rural:
        String(
          form.trabalho_fora_atividade_rural || form.local_atividade || '',
        ).trim() ||
        'Sim — vínculo urbano antigo, já encerrado, com retorno à atividade rural',
      limparModeloId: true,
    }
  }
  return null
}

/**
 * Aplica atividade no form: preenche profissão/título e limpa modelo legado.
 * Não sobrescreve profissão se o usuário já editou para algo compatível e distinto do label padrão.
 */
export function patchFormPorAtividade(
  form: Record<string, string>,
  atividade: AtividadeSeguradoEspecial,
  sexoRaw?: string | null,
): Record<string, string> {
  const sexo =
    sexoRaw ||
    form.sexo_parte_autora ||
    form.sexo_autor ||
    form.sexo ||
    ''
  const label = labelAtividadeSegurado(atividade, sexo)
  const patch: Record<string, string> = {
    [CAMPO_ATIVIDADE_SEGURADO_ESPECIAL]: atividade,
    profession: label,
    profissao: label,
    atividade: label,
  }
  if (form._modelo_id) patch._modelo_id = ''
  return patch
}

/** Migra rascunho antigo e garante atividade + profissão coerentes. */
export function normalizarFormAtividadeSeguradoEspecial(
  form: Record<string, string>,
  agentKey?: string,
): Record<string, string> {
  const next = { ...form }
  const mig = migrarModeloLegadoSmRural(next)
  if (mig) {
    Object.assign(
      next,
      patchFormPorAtividade(next, mig.atividade, next.sexo_parte_autora),
    )
    if (mig.motivo_inss && !String(next.motivo_inss || '').trim()) {
      next.motivo_inss = mig.motivo_inss
    }
    if (
      mig.trabalho_fora_atividade_rural &&
      !String(next.trabalho_fora_atividade_rural || '').trim()
    ) {
      next.trabalho_fora_atividade_rural = mig.trabalho_fora_atividade_rural
    }
    next._modelo_id = ''
  }

  let atividade = lerAtividadeSeguradoEspecial(next)
  if (!atividade && agentKey === 'apos-rural-pescador') {
    atividade = 'pescador'
  }
  if (!atividade) {
    const deduzida = deduzirAtividadeDeTexto(
      [
        next.profession,
        next.profissao,
        next.atividade,
        next.contexto,
        next.fatos,
      ]
        .filter(Boolean)
        .join(' '),
    )
    if (deduzida) atividade = deduzida
  }
  if (atividade) {
    const labelAtual = String(
      next.profession || next.profissao || next.atividade || '',
    ).trim()
    const labelPadrao = labelAtividadeSegurado(
      atividade,
      next.sexo_parte_autora,
    )
    // Se vazio ou ainda é o label padrão de outra atividade, sincroniza.
    if (!labelAtual || deduzirAtividadeDeTexto(labelAtual) === atividade) {
      Object.assign(
        next,
        patchFormPorAtividade(next, atividade, next.sexo_parte_autora),
      )
    } else {
      next[CAMPO_ATIVIDADE_SEGURADO_ESPECIAL] = atividade
    }
  }
  return next
}
