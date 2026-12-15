/**
 * Schema canônico do formulário SM rural JEF (fonte única de rótulos, ordem e sugestões).
 * Chat, aba Dados do caso, validação e petição devem ler daqui.
 *
 * Chaves novas na escrita; legadas só na leitura (rascunhos/docs antigos).
 */

export const CAMPO_PERIODO_ATIVIDADE_RURAL = 'periodo_segurado'
export const CAMPO_AFASTAMENTO_GESTACAO = 'afastamento_gestacao'
export const CAMPO_FORMA_TRABALHO = 'forma_exercicio'
export const CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL = 'trabalho_fora_atividade_rural'
export const CAMPO_MOTIVO_INDEFERIMENTO = 'motivo_inss'
export const CAMPO_PROTOCOLO_RECURSO = 'protocolo_recurso'
export const CAMPO_DATA_RECURSO = 'data_recurso'
export const CAMPO_HOUVE_RECURSO = 'houve_recurso'
export const CAMPO_HISTORICO_FATOS = 'contexto'
export const CAMPO_INSTRUCOES_PETICAO = 'extras'
export const CAMPO_OBSERVACOES_CLIENTE = 'observacoes_cliente'

/** Legado — não gravar; só ler / migrar. */
export const CAMPO_LEGADO_TEMPO_TRABALHO_PARTO = 'tempo_trabalho_parto'
/** Legado — não gravar; só ler / migrar. */
export const CAMPO_LEGADO_LOCAL_ATIVIDADE = 'local_atividade'
/**
 * Legado duplicado de período — NUNCA exibir.
 * Se só houver valor nele, copiar para periodo_segurado.
 */
export const CAMPO_LEGADO_PERIODO_SEGURADO_ESPECIAL = 'periodo_segurado_especial'

export const LABEL_PERIODO_ATIVIDADE_RURAL = 'Período de atividade rural'
export const LABEL_AFASTAMENTO_GESTACAO =
  'Afastou do trabalho durante a gestação? Quando e por quê?'
export const LABEL_FORMA_TRABALHO = 'Forma de trabalho'
export const LABEL_TRABALHO_FORA_ATIVIDADE_RURAL =
  'Trabalhou fora da atividade rural? Qual período e em quê?'
export const LABEL_MOTIVO_INDEFERIMENTO = 'Motivo do indeferimento'
export const LABEL_PROTOCOLO_RECURSO = 'Protocolo do recurso'
export const LABEL_DATA_RECURSO = 'Data do recurso'
export const LABEL_HOUVE_RECURSO = 'Houve recurso'
export const LABEL_HISTORICO_FATOS =
  'Histórico pessoal/social e Contexto do caso – Fatos'
export const LABEL_INSTRUCOES_PETICAO =
  'Instruções para a petição – Teses, legislação específica, abordagem e pedidos'
export const LABEL_OBSERVACOES_CLIENTE = 'Observações sobre o cliente'

export const TITULO_SECAO_ATIVIDADE_RURAL = 'Atividade rural'
export const TITULO_SECAO_CRIANCA = 'Informações da criança'
export const TITULO_SECAO_PROCESSO_ADMIN =
  'Informações do processo administrativo'
export const TITULO_SECAO_COMPLEMENTOS = 'Complementos'

/** Prefixo no formData: estado da sugestão por campo (`intacta` | `editada` | `apagada`). */
export const PREFIXO_SUGESTAO_ESTADO = '_sugestao_estado:'

export type EstadoSugestaoCampo = 'intacta' | 'editada' | 'apagada'

export type CampoEscritaSmMeta = {
  key: string
  label: string
  required?: boolean
  secao: string
  /** Texto-sugestão inicial (modelo pronto). */
  sugestao: string
  /** Modelo de preenchimento do formulário (não confundir com modelos de petição). */
  salvavelEmModelo?: false | 'texto' | 'marcacao'
}

/** Campos de escrita (textarea) com sugestão — ordem da seção Atividade rural. */
export const CAMPOS_ESCRITA_ATIVIDADE_RURAL: CampoEscritaSmMeta[] = [
  {
    key: CAMPO_PERIODO_ATIVIDADE_RURAL,
    label: LABEL_PERIODO_ATIVIDADE_RURAL,
    required: true,
    secao: 'atividade_rural',
    sugestao: '[ano de início] até atualmente',
    salvavelEmModelo: false,
  },
  {
    key: CAMPO_AFASTAMENTO_GESTACAO,
    label: LABEL_AFASTAMENTO_GESTACAO,
    required: true,
    secao: 'atividade_rural',
    sugestao:
      'Sim. Afastou-se das atividades mais pesadas a partir de [mês/ano], por recomendação médica, mantendo apenas tarefas leves.',
    salvavelEmModelo: 'texto',
  },
  {
    key: CAMPO_FORMA_TRABALHO,
    label: LABEL_FORMA_TRABALHO,
    secao: 'atividade_rural',
    sugestao:
      'Em regime de economia familiar, sem empregados, com o auxílio dos membros da família.',
    salvavelEmModelo: 'texto',
  },
  {
    key: CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL,
    label: LABEL_TRABALHO_FORA_ATIVIDADE_RURAL,
    required: true,
    secao: 'atividade_rural',
    sugestao: 'Não. Nunca exerceu atividade fora do meio rural.',
    salvavelEmModelo: 'texto',
  },
]

export const CAMPOS_ESCRITA_PROCESSO: CampoEscritaSmMeta[] = [
  {
    key: CAMPO_MOTIVO_INDEFERIMENTO,
    label: LABEL_MOTIVO_INDEFERIMENTO,
    required: true,
    secao: 'processo',
    sugestao:
      'Não comprovação do exercício de atividade rural no período de carência.',
    salvavelEmModelo: 'texto',
  },
]

export const CAMPOS_ESCRITA_COMPLEMENTOS: CampoEscritaSmMeta[] = [
  {
    key: CAMPO_HISTORICO_FATOS,
    label: LABEL_HISTORICO_FATOS,
    secao: 'complementos',
    sugestao:
      'A autora reside na zona rural de [município/UF] e exerce atividade rural em regime de economia familiar desde [ano]. Requereu o salário-maternidade em razão do nascimento de seu(sua) filho(a), tendo o pedido sido indeferido pelo INSS.',
    salvavelEmModelo: 'texto',
  },
  {
    key: CAMPO_INSTRUCOES_PETICAO,
    label: LABEL_INSTRUCOES_PETICAO,
    secao: 'complementos',
    sugestao:
      'Seguir o modelo padrão do escritório. Destacar o início de prova material e requerer a produção de prova testemunhal.',
    salvavelEmModelo: 'texto',
  },
  {
    key: CAMPO_OBSERVACOES_CLIENTE,
    label: LABEL_OBSERVACOES_CLIENTE,
    secao: 'complementos',
    sugestao: 'Sem observações.',
    salvavelEmModelo: 'texto',
  },
]

/** Todos os campos de escrita com sugestão (modelo pronto). */
export const CAMPOS_ESCRITA_SM_RURAL: CampoEscritaSmMeta[] = [
  ...CAMPOS_ESCRITA_ATIVIDADE_RURAL,
  ...CAMPOS_ESCRITA_PROCESSO,
  ...CAMPOS_ESCRITA_COMPLEMENTOS,
]

const META_ESCRITA = new Map(
  CAMPOS_ESCRITA_SM_RURAL.map((c) => [c.key, c] as const),
)

export function metaCampoEscritaSm(key: string): CampoEscritaSmMeta | undefined {
  return META_ESCRITA.get(key)
}

export function sugestaoCampoSm(key: string): string {
  return META_ESCRITA.get(key)?.sugestao || ''
}

export function chaveEstadoSugestao(campo: string): string {
  return `${PREFIXO_SUGESTAO_ESTADO}${campo}`
}

export function lerEstadoSugestao(
  form: Record<string, unknown> | null | undefined,
  campo: string,
): EstadoSugestaoCampo | null {
  if (!form) return null
  const v = String(form[chaveEstadoSugestao(campo)] || '').trim()
  if (v === 'intacta' || v === 'editada' || v === 'apagada') return v
  return null
}

/** Placeholders legados (compat). */
export const PLACEHOLDER_AFASTAMENTO_GESTACAO =
  'Ex.: a partir de 05/2025, por orientação médica'
export const PLACEHOLDER_TRABALHO_FORA_ATIVIDADE_RURAL =
  'Ex.: sim, de 04/2023 a 12/2025, como auxiliar de serviços'

const PENDENTE_FERNANDO =
  '[PENDENTE – definir com o Fernando como as respostas de "afastamento na gestação" e "trabalho fora da atividade rural" entram no texto da petição]'

export const PENDENTE_AFASTAMENTO_GESTACAO_PETICAO = PENDENTE_FERNANDO
export const PENDENTE_TRABALHO_FORA_PETICAO = PENDENTE_FERNANDO

function str(v: unknown): string {
  return String(v ?? '').trim()
}

/** Sem trim — usar no value controlado do formulário (não apagar espaço ao digitar). */
function strRaw(v: unknown): string {
  return String(v ?? '')
}

function temChave(form: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(form, key)
}

/**
 * Valor efetivo: chave nova se existir no objeto (mesmo vazia);
 * senão legado (rascunhos antigos).
 * Sem trim: preserva espaços enquanto a pessoa digita.
 */
function lerNovoOuLegado(
  form: Record<string, unknown> | null | undefined,
  novo: string,
  legado: string,
): string {
  if (!form || typeof form !== 'object') return ''
  if (temChave(form, novo)) return strRaw(form[novo])
  return strRaw(form[legado])
}

/** Valor efetivo do afastamento (novo ou legado). */
export function lerAfastamentoGestacao(
  form: Record<string, unknown> | null | undefined,
): string {
  return lerNovoOuLegado(
    form,
    CAMPO_AFASTAMENTO_GESTACAO,
    CAMPO_LEGADO_TEMPO_TRABALHO_PARTO,
  )
}

/** Valor efetivo de trabalho fora (novo ou legado local_atividade). */
export function lerTrabalhoForaAtividadeRural(
  form: Record<string, unknown> | null | undefined,
): string {
  return lerNovoOuLegado(
    form,
    CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL,
    CAMPO_LEGADO_LOCAL_ATIVIDADE,
  )
}

/**
 * Período de atividade rural: chave canônica, ou legado
 * periodo_segurado_especial se a canônica estiver vazia.
 */
export function lerPeriodoAtividadeRural(
  form: Record<string, unknown> | null | undefined,
): string {
  if (!form || typeof form !== 'object') return ''
  if (temChave(form, CAMPO_PERIODO_ATIVIDADE_RURAL)) {
    const v = strRaw(form[CAMPO_PERIODO_ATIVIDADE_RURAL])
    if (str(v)) return v
  }
  return strRaw(form[CAMPO_LEGADO_PERIODO_SEGURADO_ESPECIAL])
}

export function validarAfastamentoGestacao(valor: string): string | null {
  if (!str(valor)) {
    return 'Informe se afastou do trabalho durante a gestação, quando e por quê'
  }
  return null
}

export function validarTrabalhoForaAtividadeRural(valor: string): string | null {
  if (!str(valor)) {
    return 'Informe se trabalhou fora da atividade rural, o período e em quê'
  }
  return null
}

/** Detecta trechos [colchetes] ainda não preenchidos na sugestão. */
export function temColchetesPendentes(valor: string): boolean {
  return /\[[^\]]+\]/.test(String(valor || ''))
}

/** Converte [trecho] crus em [COMPLETAR: trecho] para a petição. */
export function colchetesParaCompletar(texto: string): string {
  return String(texto || '').replace(
    /\[([^\]]+)\]/g,
    (_m, inner: string) => {
      const t = String(inner || '').trim()
      if (!t) return '[COMPLETAR: …]'
      if (/^(COMPLETAR|PENDENTE)\s*:/i.test(t)) return `[${t}]`
      return `[COMPLETAR: ${t}]`
    },
  )
}

/**
 * Valores iniciais do "modelo pronto" (sugestões intactas).
 * Usar ao abrir formulário sem rascunho.
 */
export function valoresIniciaisSugestoesSmRural(): Record<string, string> {
  const out: Record<string, string> = {}
  for (const c of CAMPOS_ESCRITA_SM_RURAL) {
    out[c.key] = c.sugestao
    out[chaveEstadoSugestao(c.key)] = 'intacta'
  }
  return out
}

/**
 * Se o valor ainda é a sugestão intacta (ou estado marcado).
 * Campo vazio com estado apagada NÃO é sugestão.
 */
export function valorEhSugestaoIntacta(
  form: Record<string, unknown> | null | undefined,
  campo: string,
  valorAtual?: string,
): boolean {
  const meta = META_ESCRITA.get(campo)
  if (!meta) return false
  const estado = lerEstadoSugestao(form, campo)
  if (estado === 'editada' || estado === 'apagada') return false
  if (estado === 'intacta') return true
  const v = valorAtual != null ? valorAtual : strRaw(form?.[campo])
  return v === meta.sugestao
}

/**
 * Garante chaves novas a partir de legadas (sem apagar as antigas).
 * Migra periodo_segurado_especial → periodo_segurado se só houver o legado.
 * Útil ao carregar rascunho / enviar DADOS DO CASO à IA.
 */
export function normalizarCamposSmRuralLegados(
  form: Record<string, unknown>,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...form }
  const afast = lerAfastamentoGestacao(next)
  const fora = lerTrabalhoForaAtividadeRural(next)
  if (afast && !str(next[CAMPO_AFASTAMENTO_GESTACAO])) {
    next[CAMPO_AFASTAMENTO_GESTACAO] = afast
  }
  if (fora && !str(next[CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL])) {
    next[CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL] = fora
  }
  const periodo = lerPeriodoAtividadeRural(next)
  if (periodo && !str(next[CAMPO_PERIODO_ATIVIDADE_RURAL])) {
    next[CAMPO_PERIODO_ATIVIDADE_RURAL] = periodo
  }
  // Motivo: unificar motivo_indeferimento → motivo_inss
  const motivoAlt = str(next.motivo_indeferimento)
  if (motivoAlt && !str(next[CAMPO_MOTIVO_INDEFERIMENTO])) {
    next[CAMPO_MOTIVO_INDEFERIMENTO] = motivoAlt
  }
  // Protocolo/data do recurso → houve_recurso = sim
  const proto = str(next[CAMPO_PROTOCOLO_RECURSO] || next.numero_recurso)
  const dataRec = str(next[CAMPO_DATA_RECURSO] || next.data_recurso_administrativo)
  if (proto || dataRec) {
    next[CAMPO_HOUVE_RECURSO] = 'sim'
    if (proto && !str(next[CAMPO_PROTOCOLO_RECURSO])) {
      next[CAMPO_PROTOCOLO_RECURSO] = proto
    }
    if (dataRec && !str(next[CAMPO_DATA_RECURSO])) {
      next[CAMPO_DATA_RECURSO] = dataRec
    }
  }
  return next
}

/**
 * Preenche sugestões nos campos vazios sem estado (abertura / rascunho antigo).
 * Não sobrescreve valor do advogado nem estado apagada/editada.
 */
export function aplicarSugestoesSeVazio(
  form: Record<string, string>,
): Record<string, string> {
  const next = { ...form }
  for (const c of CAMPOS_ESCRITA_SM_RURAL) {
    const estado = lerEstadoSugestao(next, c.key)
    if (estado === 'editada' || estado === 'apagada') continue
    const atual = str(next[c.key])
    if (!atual) {
      next[c.key] = c.sugestao
      next[chaveEstadoSugestao(c.key)] = 'intacta'
    } else if (!estado && atual === c.sugestao) {
      next[chaveEstadoSugestao(c.key)] = 'intacta'
    } else if (!estado && atual !== c.sugestao) {
      next[chaveEstadoSugestao(c.key)] = 'editada'
    }
  }
  return next
}

/** Labels para chat / Dados do caso / pendências. */
export const LABELS_CAMPOS_SM_RURAL: Record<string, string> = {
  [CAMPO_PERIODO_ATIVIDADE_RURAL]: LABEL_PERIODO_ATIVIDADE_RURAL,
  [CAMPO_AFASTAMENTO_GESTACAO]: LABEL_AFASTAMENTO_GESTACAO,
  [CAMPO_FORMA_TRABALHO]: LABEL_FORMA_TRABALHO,
  [CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL]: LABEL_TRABALHO_FORA_ATIVIDADE_RURAL,
  [CAMPO_MOTIVO_INDEFERIMENTO]: LABEL_MOTIVO_INDEFERIMENTO,
  [CAMPO_PROTOCOLO_RECURSO]: LABEL_PROTOCOLO_RECURSO,
  [CAMPO_DATA_RECURSO]: LABEL_DATA_RECURSO,
  [CAMPO_HOUVE_RECURSO]: LABEL_HOUVE_RECURSO,
  [CAMPO_HISTORICO_FATOS]: LABEL_HISTORICO_FATOS,
  [CAMPO_INSTRUCOES_PETICAO]: LABEL_INSTRUCOES_PETICAO,
  [CAMPO_OBSERVACOES_CLIENTE]: LABEL_OBSERVACOES_CLIENTE,
  nome: 'Nome completo',
  cpf: 'CPF',
  data_nascimento: 'Data de nascimento',
  estado_civil: 'Estado civil',
  sexo_parte_autora: 'Sexo da parte autora',
  profession: 'Profissão / tipo de atividade',
  profissao: 'Profissão / tipo de atividade',
  nome_crianca: 'Nome da criança',
  data_nascimento_crianca: 'Data de nascimento da criança',
  cpf_crianca: 'CPF da criança',
  sexo_crianca: 'Sexo da criança',
  nb: 'NB (número do benefício)',
  data_requerimento: 'Data do requerimento',
  data_indeferimento: 'Data do indeferimento',
  autor_logradouro: 'Logradouro',
  autor_municipio: 'Município',
  autor_uf: 'UF',
  subsecao_judiciaria: 'Subseção judiciária',
}

export function labelCampoSmRural(campo: string): string {
  return LABELS_CAMPOS_SM_RURAL[campo] || campo.replace(/_/g, ' ')
}

/** Protocolo do recurso (canônico ou legado numero_recurso). */
export function lerProtocoloRecursoSm(
  form: Record<string, unknown> | null | undefined,
): string {
  if (!form || typeof form !== 'object') return ''
  return str(form[CAMPO_PROTOCOLO_RECURSO] || form.numero_recurso)
}

/** Data do recurso (canônica ou legado). */
export function lerDataRecursoSm(
  form: Record<string, unknown> | null | undefined,
): string {
  if (!form || typeof form !== 'object') return ''
  return str(form[CAMPO_DATA_RECURSO] || form.data_recurso_administrativo)
}

/**
 * Interpreta houve_recurso para petição/folha.
 * - sim/não explícito;
 * - se protocolo_recurso ou data_recurso preenchidos → true;
 * - senão null (pendente / omitir bloco).
 */
export function resolverHouveRecursoSm(
  form: Record<string, unknown> | null | undefined,
): boolean | null {
  if (!form || typeof form !== 'object') return null
  const raw = str(form[CAMPO_HOUVE_RECURSO] || form.houveRecurso)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
  if (/^(sim|s|true|1|yes)$/.test(raw)) return true
  if (/^(nao|n|false|0|no)$/.test(raw)) return false
  if (lerProtocoloRecursoSm(form) || lerDataRecursoSm(form)) return true
  return null
}
