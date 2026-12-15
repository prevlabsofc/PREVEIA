/**
 * Normaliza campos colados/extraídos no chat para o formulário Seguro-Defeso.
 * Não inventa texto jurídico — só tipagem/máscaras.
 */

import {
  mascaraMoedaBr,
  normalizarDataColada,
  percentualHonorariosParaForm,
} from '@/lib/seguro-defeso/auto-preenchimento'
import { CAMPOS_DATA_SEGURO_DEFESO } from '@/lib/seguro-defeso/validar'

/** Campos sim/não do Seguro-Defeso (chat + formulário). */
export const CAMPOS_SIM_NAO_SEGURO_DEFESO = [
  'houve_recurso',
  'tem_notificacao_orcamentaria',
  'perfil_compreensao',
  'prova_rgp',
  'prova_cei',
  'prova_reap_daes',
  'prova_historico_sd',
  'prova_cnis_ctps',
  'prova_cadunico',
  'prova_eleitoral_territorial',
  'prova_administrativa',
] as const

const CAMPOS_SIM_NAO = new Set<string>(CAMPOS_SIM_NAO_SEGURO_DEFESO)

/** Labels curtos para o resumo “Assumi Não em: …”. */
export const LABELS_SIM_NAO_ASSUMIDOS: Record<string, string> = {
  houve_recurso: 'recurso',
  tem_notificacao_orcamentaria: 'notificação orçamentária',
  perfil_compreensao: 'perfil de compreensão',
  prova_rgp: 'prova RGP',
  prova_cei: 'prova CEI',
  prova_reap_daes: 'prova REAP/DAES',
  prova_historico_sd: 'prova histórico SD',
  prova_cnis_ctps: 'prova CNIS/CTPS',
  prova_cadunico: 'prova CadÚnico',
  prova_eleitoral_territorial: 'prova eleitoral/territorial',
  prova_administrativa: 'prova administrativa',
}

const CAMPOS_VARIANTE = new Set(['variante_33', 'variante_34'])

const CAMPOS_MOEDA = new Set([
  'valor_unitario_ciclo_anterior',
  'valor_total_ciclo_anterior',
  'valor_ja_recebido',
])

const ALIASES_CAMPO: Record<string, string> = {
  der: 'der',
  'data do requerimento': 'der',
  'data do requerimento administrativo': 'der',
  'data requerimento': 'der',
  'data da der': 'der',
  'data de requerimento': 'der',
  nome: 'nome',
  cliente: 'nome',
  'nome do cliente': 'nome',
  'nome completo': 'nome',
  cpf: 'cpf',
  rg: 'rg',
  nacionalidade: 'nacionalidade',
  'estado civil': 'estado_civil',
  estado_civil: 'estado_civil',
  profissao: 'profissao',
  profissão: 'profissao',
  nascimento: 'nascimento',
  'data de nascimento': 'nascimento',
  'nascido/a': 'nascido_a',
  nascido_a: 'nascido_a',
  genero: 'nascido_a',
  gênero: 'nascido_a',
  sexo: 'nascido_a',
  endereco: 'endereco_completo',
  endereço: 'endereco_completo',
  'endereco completo': 'endereco_completo',
  'endereço completo': 'endereco_completo',
  subsecao: 'subsecao_judiciaria',
  'subseção': 'subsecao_judiciaria',
  'subsecao judiciaria': 'subsecao_judiciaria',
  'subseção judiciária': 'subsecao_judiciaria',
  'subsecao/uf': 'subsecao_judiciaria',
  protocolo: 'protocolo',
  'houve recurso': 'houve_recurso',
  'houve recurso?': 'houve_recurso',
  // "recurso" sozinho: sim/não → houve_recurso; número → numero_recurso (ver normalizar)
  recurso: 'recurso',
  'numero do recurso': 'numero_recurso',
  'número do recurso': 'numero_recurso',
  'nº do recurso': 'numero_recurso',
  'data do recurso': 'data_recurso',
  'data da decisao recursal': 'data_decisao_recursal',
  'data da decisão recursal': 'data_decisao_recursal',
  'data do indeferimento': 'data_indeferimento',
  indeferimento: 'data_indeferimento',
  'data extrato portal': 'data_extrato_portal',
  'data extrato portal da transparencia': 'data_extrato_portal',
  'periodos de beneficios anteriores': 'periodos_beneficios_anteriores',
  'períodos de benefícios anteriores': 'periodos_beneficios_anteriores',
  'beneficios anteriores': 'periodos_beneficios_anteriores',
  'benefícios anteriores': 'periodos_beneficios_anteriores',
  beneficios_anteriores: 'periodos_beneficios_anteriores',
  'nº de parcelas (ciclo anterior)': 'numero_parcelas_ciclo_anterior',
  'numero de parcelas': 'numero_parcelas_ciclo_anterior',
  parcelas: 'numero_parcelas_ciclo_anterior',
  'valor unitario': 'valor_unitario_ciclo_anterior',
  'valor unitário': 'valor_unitario_ciclo_anterior',
  'valor total': 'valor_total_ciclo_anterior',
  'valor ja recebido': 'valor_ja_recebido',
  'valor já recebido': 'valor_ja_recebido',
  colonia: 'colonia',
  colônia: 'colonia',
  'ano domicilio eleitoral': 'anos_domicilio_eleitoral',
  'ano domicílio eleitoral': 'anos_domicilio_eleitoral',
  'ano colonia': 'anos_colonia',
  'ano colônia': 'anos_colonia',
  'ano cei': 'anos_cei',
  'ano rgp': 'anos_rgp',
  'data certificado mpa': 'data_certificado_mpa',
  'data cadunico': 'data_cadunico',
  'data cadúnico': 'data_cadunico',
  'data cei': 'data_cei',
  'data rgp': 'data_rgp',
  'numero rgp': 'numero_rgp',
  'nº rgp': 'numero_rgp',
  'municipio / comunidade': 'municipio_comunidade',
  'município / comunidade': 'municipio_comunidade',
  'municipio comunidade': 'municipio_comunidade',
  'data domicilio eleitoral': 'data_domicilio_eleitoral',
  'data domicílio eleitoral': 'data_domicilio_eleitoral',
  'variante 3.3': 'variante_33',
  variante_33: 'variante_33',
  'variante 3.4': 'variante_34',
  variante_34: 'variante_34',
  'justificativa 3.3': 'justificativa_33',
  justificativa_33: 'justificativa_33',
  'municipio/uf eleitoral': 'municipio_uf_eleitoral',
  'nome da comunidade': 'nome_comunidade',
  'data fim vinculo': 'data_fim_vinculo',
  'data fim vínculo': 'data_fim_vinculo',
  'data retorno': 'data_retorno',
  'notificacao orcamentaria': 'tem_notificacao_orcamentaria',
  'notificação orçamentária': 'tem_notificacao_orcamentaria',
  notificacao_orcamentaria: 'tem_notificacao_orcamentaria',
  'tem notificacao orcamentaria': 'tem_notificacao_orcamentaria',
  'data notificacao orcamentaria': 'data_notificacao_orcamentaria',
  'data notificação orçamentária': 'data_notificacao_orcamentaria',
  'folha de rosto': 'folha_rosto_posicao',
  folha_rosto_posicao: 'folha_rosto_posicao',
  'posicao folha': 'folha_rosto_posicao',
  'posicao da folha': 'folha_rosto_posicao',
  'percentual honorarios': 'percentual_honorarios',
  'percentual de honorarios': 'percentual_honorarios',
  'percentual honorários': 'percentual_honorarios',
  honorarios: 'percentual_honorarios',
  'destaque honorarios': 'destaque_contrato',
  'destaque de honorarios': 'destaque_contrato',
  'destaque honorários': 'destaque_contrato',
  destaque_honorarios: 'destaque_contrato',
  'entrevista integral': 'entrevista_integral',
  entrevista: 'entrevista_integral',
  'teses individualizadas': 'teses_individualizadas',
  'sintese das respostas favoraveis': 'sintese_respostas_favoraveis',
  'síntese das respostas favoráveis': 'sintese_respostas_favoraveis',
  sintese: 'sintese_respostas_favoraveis',
  'respostas desfavoraveis': 'respostas_desfavoraveis',
  'respostas desfavoráveis': 'respostas_desfavoraveis',
  respostas_desfavoraveis: 'respostas_desfavoraveis',
  'perfil escolaridade': 'perfil_escolaridade',
  'perfil de escolaridade': 'perfil_escolaridade',
  escolaridade: 'perfil_escolaridade',
  'limitacao de leitura': 'limitacao_leitura',
  'limitação de leitura': 'limitacao_leitura',
  limitacao_leitura: 'limitacao_leitura',
  'sintese indeferimentos': 'sintese_indeferimentos',
  'síntese dos indeferimentos': 'sintese_indeferimentos',
  'síntese indeferimentos': 'sintese_indeferimentos',
  'poderes procuracao': 'poderes_procuracao',
  'poderes da procuracao': 'poderes_procuracao',
  'poderes da procuração': 'poderes_procuracao',
  'poderes conforme procuracao': 'poderes_procuracao',
  'poderes conforme procuração': 'poderes_procuracao',
  'poderes conforme': 'poderes_procuracao',
  'renuncia excedente': 'renuncia_excedente',
  territorio: 'territorio',
  território: 'territorio',
  vinculos: 'vinculos',
  vínculos: 'vinculos',
  provas_juntadas: 'provas_juntadas',
  'provas juntadas': 'provas_juntadas',
  questionario: 'questionario',
  questionário: 'questionario',
  'auxilio de terceiros': 'auxilio_terceiros_entrevista',
  'auxílio de terceiros': 'auxilio_terceiros_entrevista',
  auxilio_terceiros: 'auxilio_terceiros_entrevista',
  'celular proprio': 'celular_proprio',
  'celular próprio': 'celular_proprio',
  'economia familiar': 'economia_familiar',
  'atividades complementares': 'atividades_complementares',
}

function normChave(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    // Notas entre parênteses ("folha de rosto", etc.) não fazem parte do rótulo canônico.
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[_:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Mapeia rótulo livre → chave snake_case do formulário. */
export function chaveFormSeguroDefesoDeRotulo(rotulo: string): string | null {
  const n = normChave(rotulo)
  if (!n) return null
  if (ALIASES_CAMPO[n]) return ALIASES_CAMPO[n]
  // Prefixo conhecido: "perfil de escolaridade …" / "poderes conforme …"
  if (n.startsWith('perfil de escolaridade') || n.startsWith('perfil escolaridade')) {
    return 'perfil_escolaridade'
  }
  if (
    n.startsWith('poderes conforme') ||
    n.startsWith('poderes da procuracao') ||
    n.startsWith('poderes procuracao')
  ) {
    return 'poderes_procuracao'
  }
  const snake = n.replace(/\s+/g, '_')
  if (/^[a-z0-9_]+$/.test(snake) && snake.length > 1) return snake
  return null
}

/**
 * Campos de linha única: não podem absorver quebras nem rótulos vizinhos
 * (ex.: endereço engolindo "Perfil de escolaridade (folha de rosto): …").
 */
export const CAMPOS_LINHA_UNICA_SD = new Set([
  'nome',
  'nacionalidade',
  'estado_civil',
  'profissao',
  'nascido_a',
  'nascimento',
  'rg',
  'cpf',
  'endereco_completo',
  'subsecao_judiciaria',
  'protocolo',
  'der',
  'houve_recurso',
  'numero_recurso',
  'data_recurso',
  'data_decisao_recursal',
  'data_indeferimento',
  'data_extrato_portal',
  'colonia',
  'numero_rgp',
  'municipio_comunidade',
  'variante_33',
  'variante_34',
  'tem_notificacao_orcamentaria',
  'percentual_honorarios',
  'perfil_escolaridade',
  'poderes_procuracao',
  'perfil_compreensao',
  'numero_parcelas_ciclo_anterior',
  'valor_unitario_ciclo_anterior',
  'valor_total_ciclo_anterior',
  'valor_ja_recebido',
  'anos_domicilio_eleitoral',
  'anos_colonia',
  'anos_cei',
  'anos_rgp',
  'data_certificado_mpa',
  'data_cadunico',
  'data_cei',
  'data_rgp',
  'data_domicilio_eleitoral',
  'data_fim_vinculo',
  'data_retorno',
  'data_notificacao_orcamentaria',
  'municipio_uf_eleitoral',
  'nome_comunidade',
  'celular_proprio',
])

/** Padrões que indicam contaminação por rótulos/seções vizinhas. */
const RE_CONTAMINACAO_CAMPO =
  /(?:\(folha de rosto\)|perfil de escolaridade|poderes conforme|ju[ií]zo e processo|^\s*\d+\s*\))/i

const RE_PROXIMO_ROTULO_INLINE =
  /\s+(?:Perfil de escolaridade|Poderes conforme|Escolaridade|Poderes da procura[cç][aã]o|S[ií]ntese dos indeferimentos|Subse[cç][aã]o|Protocolo|Nascimento|Nacionalidade|Estado civil|Profiss[aã]o|CPF|RG|Col[oô]nia|Munic[ií]pio)(?:\s*\([^)]*\))?\s*[:：]/i

const RE_CABECALHO_NUMERADO = /(?:^|\n)\s*\d+\s*\)\s*[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/

/**
 * Corta valor de linha única no 1º "\n", no próximo rótulo conhecido ou
 * cabeçalho numerado ("2) JUÍZO…"). Remove contaminação residual.
 */
export function limparValorLinhaUnicaSd(chave: string, valor: string): string {
  if (!CAMPOS_LINHA_UNICA_SD.has(chave)) return String(valor ?? '')
  let v = String(valor ?? '')
  if (!v) return ''

  // Primeira linha apenas
  const nl = v.search(/\r?\n/)
  if (nl >= 0) v = v.slice(0, nl)

  // Rótulo vizinho colado na mesma linha (sem quebra)
  const mRotulo = RE_PROXIMO_ROTULO_INLINE.exec(v)
  if (mRotulo && mRotulo.index > 0) {
    v = v.slice(0, mRotulo.index)
  }

  // Cabeçalho numerado colado
  const mCab = RE_CABECALHO_NUMERADO.exec(v)
  if (mCab && (mCab.index ?? 0) > 0) {
    v = v.slice(0, mCab.index)
  }

  v = v.trim()

  // Se ainda parece contaminado, fica só o trecho antes do padrão
  if (RE_CONTAMINACAO_CAMPO.test(v)) {
    const idx = v.search(RE_CONTAMINACAO_CAMPO)
    if (idx > 0) v = v.slice(0, idx).trim()
    else if (chave === 'endereco_completo' || chave === 'nome' || chave === 'profissao') {
      // Valor inteiro é lixo de outro campo — zera para forçar reextração
      return ''
    }
  }

  return v.trim()
}

/** True se o valor de linha única ainda contém rótulos/seções estranhas. */
export function valorCampoSdContaminado(chave: string, valor: string): boolean {
  if (!CAMPOS_LINHA_UNICA_SD.has(chave)) return false
  const v = String(valor ?? '')
  if (!v) return false
  if (/\r?\n/.test(v)) return true
  if (RE_CONTAMINACAO_CAMPO.test(v)) return true
  if (RE_PROXIMO_ROTULO_INLINE.test(v)) return true
  if (RE_CABECALHO_NUMERADO.test(v)) return true
  return false
}

/**
 * Limpa todos os campos de linha única do form; retorna se algo mudou.
 * Usado pós-merge e na tool de geração (até 2 retentativas de reextração).
 */
export function sanitizarCamposLinhaUnicaSd(
  form: Record<string, string>,
): { form: Record<string, string>; alterou: boolean; contaminados: string[] } {
  const out: Record<string, string> = { ...form }
  const contaminados: string[] = []
  let alterou = false
  for (const chave of Object.keys(out)) {
    if (!CAMPOS_LINHA_UNICA_SD.has(chave)) continue
    const antes = String(out[chave] ?? '')
    if (!antes) continue
    if (valorCampoSdContaminado(chave, antes)) contaminados.push(chave)
    const limpo = limparValorLinhaUnicaSd(chave, antes)
    if (limpo !== antes) {
      out[chave] = limpo
      alterou = true
    }
  }
  return { form: out, alterou, contaminados }
}

export function normalizarSimNao(raw: string): string {
  const t = normChave(raw)
  if (!t) return ''
  if (
    t === 'sim' ||
    t === 's' ||
    t === 'yes' ||
    t === 'true' ||
    t === '1'
  ) {
    return 'sim'
  }
  if (
    t === 'nao' ||
    t === 'não' ||
    t === 'n' ||
    t === 'no' ||
    t === 'false' ||
    t === '0'
  ) {
    return 'nao'
  }
  return String(raw || '').trim()
}

export function normalizarVariante(raw: string): string {
  const t = String(raw || '')
    .trim()
    .toUpperCase()
  if (t === 'A' || t === 'B' || t === 'OUTRA') return t
  const m = t.match(/\b([AB]|OUTRA)\b/)
  return m ? m[1] : t
}

/** Gênero/sexo livre → nascido | nascida (sem "(a)"). */
export function normalizarGeneroParaNascidoA(raw: string): string {
  const t = normChave(raw)
  if (!t) return ''
  if (
    t === 'nascido' ||
    t === 'masculino' ||
    t === 'm' ||
    t === 'homem' ||
    t === 'pescador' ||
    t === 'male'
  ) {
    return 'nascido'
  }
  if (
    t === 'nascida' ||
    t === 'feminino' ||
    t === 'f' ||
    t === 'mulher' ||
    t === 'pescadora' ||
    t === 'female'
  ) {
    return 'nascida'
  }
  return String(raw || '').trim()
}

const EXTENSO_PARA_NUMERO: Record<string, number> = {
  uma: 1,
  um: 1,
  duas: 2,
  dois: 2,
  tres: 3,
  três: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
}

/** Extrai períodos AAAA/AAAA e quantidade de parcelas de texto livre do chat. */
export function extrairPeriodosEParcelasBeneficio(raw: string): {
  periodos: string[]
  textoPeriodos: string
  parcelas: number | null
} {
  const v = String(raw ?? '').trim()
  const periodos: string[] = []
  const seen = new Set<string>()
  for (const m of v.matchAll(/\b(20\d{2})\s*\/\s*(20\d{2})\b/g)) {
    const p = `${m[1]}/${m[2]}`
    if (!seen.has(p)) {
      seen.add(p)
      periodos.push(p)
    }
  }
  let parcelas: number | null = null
  const mNum = v.match(/(\d+)\s*parcelas?/i)
  if (mNum) {
    const n = Number(mNum[1])
    if (Number.isFinite(n) && n > 0) parcelas = n
  } else {
    const mExt = v.match(
      /\b(uma|um|duas|dois|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez)\s+parcelas?/i,
    )
    if (mExt) {
      const key = mExt[1]!.toLowerCase()
      parcelas = EXTENSO_PARA_NUMERO[key] ?? null
    }
  }
  return {
    periodos,
    textoPeriodos: formatarListaPeriodosBeneficio(periodos),
    parcelas,
  }
}

/** "2024/2025"; vários → "2022/2023 e 2024/2025" / "a, b e c". */
export function formatarListaPeriodosBeneficio(periodos: string[]): string {
  const ps = periodos.map((p) => p.trim()).filter(Boolean)
  if (!ps.length) return ''
  if (ps.length === 1) return ps[0]!
  if (ps.length === 2) return `${ps[0]} e ${ps[1]}`
  return `${ps.slice(0, -1).join(', ')} e ${ps[ps.length - 1]}`
}

/** "nenhum" / "primeiro pedido" / array vazio → sentinel "nenhum". */
export function normalizarBeneficiosAnteriores(raw: string): string {
  const v = String(raw ?? '').trim()
  if (!v) return ''
  if (v.startsWith('[') && v.endsWith(']')) {
    try {
      const parsed = JSON.parse(v) as unknown
      if (Array.isArray(parsed) && parsed.length === 0) return 'nenhum'
    } catch {
      /* texto livre */
    }
  }
  const n = normChave(v)
  if (
    n === 'nenhum' ||
    n === 'nenhuma' ||
    n === 'nao' ||
    n === 'nao houve' ||
    n === 'nao houve beneficios' ||
    n === 'sem beneficios' ||
    n === 'sem beneficio' ||
    n === 'primeiro pedido' ||
    n === '1o pedido' ||
    n === 'n/a' ||
    n === '[]'
  ) {
    return 'nenhum'
  }
  const { textoPeriodos, periodos } = extrairPeriodosEParcelasBeneficio(v)
  if (periodos.length) return textoPeriodos
  return v
}

/** Recurso: sim/não → houve_recurso; senão número → numero_recurso. */
function resolverCampoRecurso(
  valor: string,
): { chave: string; valor: string } {
  const sn = normalizarSimNao(valor)
  if (sn === 'sim' || sn === 'nao') {
    return { chave: 'houve_recurso', valor: sn }
  }
  return { chave: 'numero_recurso', valor: String(valor || '').trim() }
}

export function normalizarValorCampoSd(chave: string, valor: string): string {
  const bruto = CAMPOS_LINHA_UNICA_SD.has(chave)
    ? limparValorLinhaUnicaSd(chave, String(valor ?? ''))
    : String(valor ?? '')
  const v = bruto.trim()
  if (!v) return ''

  if (chave === 'nascido_a') return normalizarGeneroParaNascidoA(v)
  if (chave === 'periodos_beneficios_anteriores') {
    return normalizarBeneficiosAnteriores(v)
  }
  if (chave === 'numero_parcelas_ciclo_anterior') {
    const { parcelas } = extrairPeriodosEParcelasBeneficio(v)
    if (parcelas != null) return String(parcelas)
    const soNum = v.replace(/\D/g, '')
    return soNum || v
  }
  if (CAMPOS_SIM_NAO.has(chave)) return normalizarSimNao(v)
  if (CAMPOS_VARIANTE.has(chave)) return normalizarVariante(v)
  if ((CAMPOS_DATA_SEGURO_DEFESO as readonly string[]).includes(chave)) {
    return normalizarDataColada(v)
  }
  if (chave === 'percentual_honorarios') {
    return percentualHonorariosParaForm(v)
  }
  if (CAMPOS_MOEDA.has(chave)) {
    if (/r\$/i.test(v) || /\d/.test(v)) return mascaraMoedaBr(v)
    return v
  }
  if (chave === 'cpf') {
    const d = v.replace(/\D/g, '')
    if (d.length === 11) {
      return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
    }
    return v
  }
  return v
}

function chaveCanonicaSd(kRaw: string): string | null {
  const chave =
    chaveFormSeguroDefesoDeRotulo(kRaw) ||
    (/^[a-z0-9_]+$/i.test(kRaw) ? kRaw.toLowerCase() : null)
  if (!chave || chave.startsWith('_')) return null
  return chave
}

/** Converte valor da tool (string, lista de entrevista, etc.) em texto de formulário. */
export function valorPatchParaString(
  vRaw: string | number | boolean | null | undefined | unknown,
): string | null {
  if (vRaw == null) return null
  if (typeof vRaw === 'boolean') return vRaw ? 'sim' : 'nao'
  if (Array.isArray(vRaw)) {
    if (vRaw.length === 0) return '[]'
    // Entrevista [{pergunta,resposta}] ou lista de provas
    if (
      vRaw.every(
        (x) =>
          x &&
          typeof x === 'object' &&
          ('pergunta' in (x as object) || 'resposta' in (x as object)),
      )
    ) {
      return formatarEntrevistaLiteral(
        vRaw as Array<{ pergunta?: string; resposta?: string }>,
      )
    }
    return vRaw.map((x) => String(x ?? '').trim()).filter(Boolean).join(', ')
  }
  if (typeof vRaw === 'object') {
    try {
      return JSON.stringify(vRaw)
    } catch {
      return String(vRaw)
    }
  }
  return String(vRaw)
}

/** Entrevista literal IA1 — uma pergunta/resposta por bloco. */
export function formatarEntrevistaLiteral(
  itens: Array<{ pergunta?: string; resposta?: string }>,
): string {
  return itens
    .map((it) => {
      const p = String(it.pergunta || '').trim()
      const r = String(it.resposta || '').trim()
      if (!p && !r) return ''
      if (p && r) return `Pergunta: ${p}\nResposta: ${r}`
      return p || r
    })
    .filter(Boolean)
    .join('\n\n')
}

/** Aplica patch; vazio não sobrescreve (salvo forceOverwrite). */
export function mesclarCamposSeguroDefeso(
  base: Record<string, string>,
  patch: Record<string, string | number | boolean | null | undefined | unknown>,
  opts?: { forceOverwrite?: boolean },
): Record<string, string> {
  const out: Record<string, string> = { ...base }
  const force = Boolean(opts?.forceOverwrite)
  for (const [kRaw, vRaw] of Object.entries(patch || {})) {
    let chave = chaveCanonicaSd(kRaw)
    if (!chave) continue
    const raw = valorPatchParaString(vRaw)
    if (raw == null) continue

    if (chave === 'recurso') {
      const r = resolverCampoRecurso(raw)
      chave = r.chave
      const norm = normalizarValorCampoSd(chave, r.valor)
      if (!norm && !force) continue
      if (norm || force) out[chave] = norm
      continue
    }

    // Benefícios anteriores: separa períodos × parcelas ("…2024/2025, com quatro parcelas").
    if (chave === 'periodos_beneficios_anteriores') {
      const { textoPeriodos, periodos, parcelas } =
        extrairPeriodosEParcelasBeneficio(raw)
      const norm = normalizarBeneficiosAnteriores(raw)
      if (norm || force) out[chave] = norm || ''
      if (
        periodos.length &&
        parcelas != null &&
        (!out.numero_parcelas_ciclo_anterior || force)
      ) {
        out.numero_parcelas_ciclo_anterior = String(parcelas)
      }
      if (textoPeriodos && periodos.length) out[chave] = textoPeriodos
      continue
    }

    // Teses: array de strings → um item por linha (sem rótulo "Tese N:").
    if (chave === 'teses_individualizadas' && Array.isArray(vRaw)) {
      const linhas = (vRaw as unknown[])
        .map((x) =>
          String(x ?? '')
            .trim()
            .replace(/^Tese\s*\d+\s*[:.\-–—]\s*/i, ''),
        )
        .filter(Boolean)
      const joined = linhas.join('\n')
      if (joined || force) out[chave] = joined
      continue
    }

    const norm = normalizarValorCampoSd(chave, raw)
    if (!norm && !force) continue
    if (norm || force) out[chave] = norm
  }
  return sanitizarCamposLinhaUnicaSd(out).form
}

/** Heurística de dados de teste — não bloqueia e não deve gerar pergunta. */
export function avisoDadosTesteSeguroDefeso(
  form: Record<string, string>,
): string | null {
  const partes: string[] = []
  const cpf = String(form.cpf || '').replace(/\D/g, '')
  if (cpf && /^0+$/.test(cpf)) partes.push('CPF')
  const rgp = String(form.numero_rgp || '').replace(/\D/g, '')
  if (rgp && /^0+$/.test(rgp)) partes.push('nº do RGP')
  const protocolo = String(form.protocolo || '').replace(/\D/g, '')
  if (protocolo && /0{5,}/.test(protocolo)) partes.push('protocolo')
  const nome = String(form.nome || '').toLowerCase()
  if (/\b(teste|fictic|exemplo)\b/.test(nome)) partes.push('nome')
  if (!partes.length) return null
  return `Aviso (não bloqueia): ${partes.join(', ')} com cara de teste.`
}

export function faltamFigurasSeguroDefeso(form: Record<string, string>): boolean {
  return (
    !String(form.figura_01_src || '').trim() &&
    !String(form.figura_02_src || '').trim()
  )
}

/** Sim/não ainda sem valor (nem sim nem não). */
export function listarSimNaoAusentesSeguroDefeso(
  form: Record<string, string>,
): string[] {
  const out: string[] = []
  for (const chave of CAMPOS_SIM_NAO_SEGURO_DEFESO) {
    const atual = normalizarSimNao(String(form[chave] || ''))
    if (atual === 'sim' || atual === 'nao') continue
    out.push(chave)
  }
  return out
}

/**
 * Preenche sim/não ausentes com "nao" (efeito: notificação orçamentária = Não
 * remove o capítulo X e renumera). Retorna labels curtos para o resumo.
 */
export function aplicarDefaultsSimNaoAusentes(
  form: Record<string, string>,
): string[] {
  const assumidos: string[] = []
  for (const chave of listarSimNaoAusentesSeguroDefeso(form)) {
    form[chave] = 'nao'
    assumidos.push(LABELS_SIM_NAO_ASSUMIDOS[chave] || chave.replace(/_/g, ' '))
  }
  return assumidos
}

export function labelsSimNaoAusentes(chaves: string[]): string[] {
  return chaves.map(
    (chave) => LABELS_SIM_NAO_ASSUMIDOS[chave] || chave.replace(/_/g, ' '),
  )
}

export function linhaAssumidosSimNao(assumidos: string[]): string | null {
  if (!assumidos.length) return null
  return `Assumi Não em: ${assumidos.join(', ')}`
}

/** Meta da parada única (não é campo do formulário da peça). */
export const META_PARADA_UNICA_SD = 'parada_unica_feita'
export const META_PARADA_OBRIGATORIOS_SD = 'parada_obrigatorios'

/**
 * Extrai pares rótulo: valor de texto colado (linhas "Campo: valor" ou seções).
 * Usado no merge de respostas curtas do usuário — a IA também envia JSON tipado.
 */
export function extrairCamposColadosSeguroDefeso(
  texto: string,
): Record<string, string> {
  const out: Record<string, string> = {}
  const lines = String(texto || '').split(/\r?\n/)
  let bufKey: string | null = null
  let bufVal: string[] = []

  const flush = () => {
    if (!bufKey) return
    const chave = chaveFormSeguroDefesoDeRotulo(bufKey)
    const val = bufVal.join('\n').trim()
    if (chave && val) {
      if (chave === 'recurso') {
        const r = resolverCampoRecurso(val)
        out[r.chave] = normalizarValorCampoSd(r.chave, r.valor)
      } else {
        out[chave] = normalizarValorCampoSd(chave, val)
      }
    }
    bufKey = null
    bufVal = []
  }

  for (const line of lines) {
    const trimmed = line.trim()
    // Cabeçalho numerado ("2) JUÍZO E PROCESSO") — fecha campo atual
    if (/^\d+\s*\)\s*\S/.test(trimmed)) {
      flush()
      continue
    }
    const m = /^([A-Za-zÀ-ü0-9 .\/\-_%ºª()]+)\s*[:：]\s*(.*)$/.exec(trimmed)
    if (m) {
      const talvezChave = chaveFormSeguroDefesoDeRotulo(m[1])
      if (talvezChave) {
        flush()
        bufKey = m[1]
        bufVal = m[2] ? [m[2]] : []
        continue
      }
    }
    if (bufKey) {
      const chaveAtual = chaveFormSeguroDefesoDeRotulo(bufKey)
      // Linha única: não acumular continuação (evita engolir rótulos vizinhos)
      if (chaveAtual && CAMPOS_LINHA_UNICA_SD.has(chaveAtual)) {
        continue
      }
      bufVal.push(line)
    }
  }
  flush()

  // Entrevista sem rótulo canônico: blocos "Pergunta:/Resposta:" soltos
  if (!out.entrevista_integral) {
    const entrevista = extrairEntrevistaLiteralDoTexto(texto)
    if (entrevista) out.entrevista_integral = entrevista
  }

  return enriquecerCamposExtraidosSeguroDefeso(
    sanitizarCamposLinhaUnicaSd(out).form,
  )
}

/** Detecta Q&A literais no texto (IA1). */
export function extrairEntrevistaLiteralDoTexto(texto: string): string {
  const blocks: Array<{ pergunta: string; resposta: string }> = []
  const re =
    /(?:^|\n)\s*(?:Pergunta|P)\s*[:.\-]?\s*([^\n]+)\s*(?:\n)\s*(?:Resposta|R)\s*[:.\-]?\s*([^\n]+)/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(String(texto || '')))) {
    const pergunta = String(m[1] || '').trim()
    const resposta = String(m[2] || '').trim()
    if (pergunta || resposta) blocks.push({ pergunta, resposta })
  }
  if (!blocks.length) return ''
  return formatarEntrevistaLiteral(blocks)
}

function marcarProvasDeLista(
  form: Record<string, string>,
  listaRaw: string,
): void {
  const lista = normChave(listaRaw)
  if (!lista) return
  const regras: Array<{ re: RegExp; chave: string }> = [
    { re: /\brgp\b/, chave: 'prova_rgp' },
    { re: /\bcei\b/, chave: 'prova_cei' },
    { re: /\breap\b|\bdaes?\b/, chave: 'prova_reap_daes' },
    { re: /\bhistorico\b|\bsdpa\b|\bportal/, chave: 'prova_historico_sd' },
    { re: /\bcnis\b|\bctps\b/, chave: 'prova_cnis_ctps' },
    { re: /\bcad[\s_-]?unico\b/, chave: 'prova_cadunico' },
    { re: /\beleitoral\b|\bterritorial\b|\btitulo\b/, chave: 'prova_eleitoral_territorial' },
    { re: /\badministrativ/, chave: 'prova_administrativa' },
  ]
  for (const r of regras) {
    if (r.re.test(lista)) form[r.chave] = 'sim'
  }
  // Mantém a lista crua para auditoria / card
  form.provas_juntadas = String(listaRaw || '').trim()
}

function aplicarTerritorio(
  form: Record<string, string>,
  raw: string,
): void {
  const n = normChave(raw)
  if (!n) return
  form.territorio = String(raw || '').trim()
  if (
    /^a\b/.test(n) ||
    n.includes('mora e vota') ||
    n.includes('mora e vota na') ||
    (n.includes('mora') && n.includes('vota') && !n.includes('cidade'))
  ) {
    form.variante_33 = 'A'
  } else if (
    /^b\b/.test(n) ||
    n.includes('vota na cidade') ||
    n.includes('vota na sede')
  ) {
    form.variante_33 = 'B'
  }
}

function aplicarVinculos(form: Record<string, string>, raw: string): void {
  const n = normChave(raw)
  if (!n) return
  form.vinculos = String(raw || '').trim()
  if (n === 'nenhum' || n.startsWith('nenhum') || n.includes('sem vinculo')) {
    form.variante_34 = 'A'
    return
  }
  if (n.includes('encerrado') || n.includes('encerrados')) {
    form.variante_34 = 'B'
    const datas = String(raw).match(/\d{2}\/\d{2}\/\d{4}/g) || []
    if (datas[0] && !form.data_fim_vinculo) {
      form.data_fim_vinculo = normalizarDataColada(datas[0])
    }
    if (datas[1] && !form.data_retorno) {
      form.data_retorno = normalizarDataColada(datas[1])
    }
  }
}

function aplicarQuestionarioLivre(
  form: Record<string, string>,
  raw: string,
): void {
  form.questionario = String(raw || '').trim()
  const n = normChave(raw)
  if (!n) return
  // Auxílio de terceiros
  if (/auxilio de terceiros\s*[:\-]?\s*sim/.test(n) || /com auxilio/.test(n)) {
    if (!form.auxilio_terceiros_entrevista) {
      form.auxilio_terceiros_entrevista = String(raw).trim()
    }
  }
  if (/celular (proprio|próprio)\s*[:\-]?\s*(sim|nao|não)/.test(n)) {
    const m = /celular[^:\n]*[:\-]?\s*(sim|nao|não)/i.exec(raw)
    if (m) form.celular_proprio = normalizarSimNao(m[1])
  }
  if (/economia familiar/.test(n)) {
    form.economia_familiar = String(raw).trim()
  }
  if (/atividades complementares/.test(n)) {
    form.atividades_complementares = String(raw).trim()
  }
}

/**
 * Pós-processa campos já mapeados: território, vínculos, provas, escolaridade→6.3,
 * questionário → IA4, respostas desfavoráveis → IA2 se teses vazias.
 */
export function enriquecerCamposExtraidosSeguroDefeso(
  campos: Record<string, string>,
): Record<string, string> {
  const form = { ...campos }

  if (form.provas_juntadas) marcarProvasDeLista(form, form.provas_juntadas)
  if (form.territorio) aplicarTerritorio(form, form.territorio)
  if (form.vinculos) aplicarVinculos(form, form.vinculos)
  if (form.questionario) aplicarQuestionarioLivre(form, form.questionario)

  // Escolaridade / limitação de leitura → manter 6.3 (perfil_compreensao=sim)
  const esc = normChave(form.perfil_escolaridade || '')
  const limLeitura = normalizarSimNao(form.limitacao_leitura || '')
  const limitacaoPorEscolaridade =
    /fundamental incompleto|analfabet|limitacao de leitura|não sabe ler|nao sabe ler|baixa escolaridade/.test(
      esc,
    ) || /limitacao|leitura/.test(esc)
  if (limLeitura === 'sim' || limitacaoPorEscolaridade) {
    if (!form.perfil_compreensao || form.perfil_compreensao === '') {
      form.perfil_compreensao = 'sim'
    }
  }

  // IA2: respostas desfavoráveis → teses se ainda vazias
  if (form.respostas_desfavoraveis && !String(form.teses_individualizadas || '').trim()) {
    form.teses_individualizadas = form.respostas_desfavoraveis
  }

  // IA4: auxílio de terceiros confirmado
  const aux = form.auxilio_terceiros_entrevista || ''
  if (aux && !/^(nao|não|n)$/i.test(aux.trim())) {
    // mantém texto puro para o marcador IA4
    form.auxilio_terceiros_entrevista = aux.trim()
  }

  // Síntese dos indeferimentos padrão a partir da data
  if (
    !String(form.sintese_indeferimentos || '').trim() &&
    String(form.data_indeferimento || '').trim()
  ) {
    form.sintese_indeferimentos = `o benefício foi indeferido em ${form.data_indeferimento}`
  }

  return form
}

/**
 * Prioridade: mensagem atual > form_data da tool > rascunho > cadastro.
 * Campos só no cadastro/rascunho entram se a mensagem não os informou.
 * Não reaproveita texto de geração anterior quando a mensagem traz o campo.
 */
export function mesclarPrioridadeMensagemSeguroDefeso(opts: {
  mensagem?: string | null
  form_data?: Record<string, string | number | boolean | null | undefined | unknown> | null
  rascunho?: Record<string, string | number | boolean | null | undefined | unknown> | null
  cadastro?: Record<string, string | number | boolean | null | undefined | unknown> | null
}): Record<string, string> {
  const daMensagem = opts.mensagem
    ? extrairCamposColadosSeguroDefeso(opts.mensagem)
    : {}
  const doCadastro = mesclarCamposSeguroDefeso(
    {},
    (opts.cadastro || {}) as Record<string, string>,
  )
  const doRascunho = mesclarCamposSeguroDefeso(
    {},
    (opts.rascunho || {}) as Record<string, string>,
  )
  const doFormData = enriquecerCamposExtraidosSeguroDefeso(
    mesclarCamposSeguroDefeso(
      {},
      (opts.form_data || {}) as Record<string, string>,
    ),
  )

  // Base: cadastro → rascunho → form_data → mensagem (última ganha)
  let out = { ...doCadastro }
  out = { ...out, ...doRascunho }
  out = { ...out, ...doFormData }
  out = { ...out, ...daMensagem }

  // Se a mensagem afirmou benefícios vazios, zera ciclo anterior herdado do rascunho
  if (
    daMensagem.periodos_beneficios_anteriores === 'nenhum' ||
    doFormData.periodos_beneficios_anteriores === 'nenhum'
  ) {
    out.periodos_beneficios_anteriores = 'nenhum'
    delete out.numero_parcelas_ciclo_anterior
    delete out.valor_unitario_ciclo_anterior
    delete out.valor_total_ciclo_anterior
  }

  // Entrevista da mensagem sempre vence resumo antigo
  if (daMensagem.entrevista_integral) {
    out.entrevista_integral = daMensagem.entrevista_integral
  }

  let limpo = enriquecerCamposExtraidosSeguroDefeso(out)
  // Até 2 passes: limpa contaminação e, se endereço/nome zerou, tenta reextrair da mensagem
  for (let tentativa = 0; tentativa < 2; tentativa += 1) {
    const { form, contaminados } = sanitizarCamposLinhaUnicaSd(limpo)
    limpo = form
    if (!contaminados.length) break
    if (!opts.mensagem) break
    const re = extrairCamposColadosSeguroDefeso(opts.mensagem)
    for (const chave of contaminados) {
      const v = String(re[chave] || '').trim()
      if (v && !valorCampoSdContaminado(chave, v)) {
        limpo[chave] = normalizarValorCampoSd(chave, v)
      }
    }
  }
  return sanitizarCamposLinhaUnicaSd(limpo).form
}
