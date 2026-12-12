/**
 * Tipos e helpers do formulário de Contrato de Honorários (reformulação).
 */

export type TipoHonorarioNovo = 'fixo' | 'percentual' | 'mesclado'

export type FormaPagamentoFixo =
  | 'a_vista'
  | 'parcelas'
  | 'entrada_parcelas'

export type BasePercentualId =
  | 'retroativo'
  | 'proveito_economico'
  | 'danos_morais_astreintes'

export type FaseRecurso =
  | 'recurso_inominado'
  | 'apelacao_trf'
  | 'instancias_superiores'

export type BasePercentualForm = {
  id: BasePercentualId
  ativo: boolean
  percentual: string
  /** Obrigatório quando id === proveito_economico */
  mesesBeneficio: string
}

export type RecursoMajoracaoForm = {
  ativo: boolean
  modo: 'valor_fixo' | 'porcentagem'
  valor: string
  fase: FaseRecurso
}

export type HonorariosFormState = {
  tipoHonorario: TipoHonorarioNovo
  /** Parte fixa (fixo ou mesclado) */
  valorFixo: string
  formaPagamento: FormaPagamentoFixo
  qtdParcelas: string
  valorEntrada: string
  datasPagamento: string
  /** Bases percentuais (percentual ou mesclado) */
  bases: BasePercentualForm[]
  /** Opcional em qualquer opção com percentual */
  valorMinimo: string
  recurso: RecursoMajoracaoForm
  prazoMeses: string
  semPrazoEstimado: boolean
  oabUfTabela: string
  oabItemAplicado: string
  usarModeloPessoal: boolean
  modeloPessoalId: string
  descricaoServico: string
}

export const BASES_PERCENTUAIS_META: {
  id: BasePercentualId
  label: string
  hint?: string
}[] = [
  {
    id: 'retroativo',
    label: 'Percentual sobre o retroativo (%)',
  },
  {
    id: 'proveito_economico',
    label: 'Percentual do proveito econômico (%)',
    hint: 'Informe obrigatoriamente a quantidade de meses de benefício considerados.',
  },
  {
    id: 'danos_morais_astreintes',
    label: 'Percentual em eventual condenação em danos morais e astreintes (%)',
  },
]

export const FASES_RECURSO: { id: FaseRecurso; label: string }[] = [
  { id: 'recurso_inominado', label: 'Recurso inominado / Turma Recursal' },
  { id: 'apelacao_trf', label: 'Apelação / TRF' },
  { id: 'instancias_superiores', label: 'Instâncias superiores' },
]

export function basesIniciais(): BasePercentualForm[] {
  return BASES_PERCENTUAIS_META.map((b) => ({
    id: b.id,
    ativo: b.id === 'retroativo',
    percentual: '',
    mesesBeneficio: '',
  }))
}

export function honorariosFormInicial(oabUf = ''): HonorariosFormState {
  return {
    tipoHonorario: 'percentual',
    valorFixo: '',
    formaPagamento: 'a_vista',
    qtdParcelas: '2',
    valorEntrada: '',
    datasPagamento: '',
    bases: basesIniciais(),
    valorMinimo: '',
    recurso: {
      ativo: false,
      modo: 'porcentagem',
      valor: '',
      fase: 'apelacao_trf',
    },
    prazoMeses: '12',
    semPrazoEstimado: false,
    oabUfTabela: oabUf.toUpperCase(),
    oabItemAplicado: '',
    usarModeloPessoal: false,
    modeloPessoalId: '',
    descricaoServico: '',
  }
}

export function temParteFixa(tipo: TipoHonorarioNovo): boolean {
  return tipo === 'fixo' || tipo === 'mesclado'
}

export function temPartePercentual(tipo: TipoHonorarioNovo): boolean {
  return tipo === 'percentual' || tipo === 'mesclado'
}

export type ErroHonorariosCampo = {
  campo: string
  mensagem: string
}

/** Valida só após clique em gerar — retorna lista de erros. */
export function validarHonorariosForm(
  h: HonorariosFormState,
): ErroHonorariosCampo[] {
  const erros: ErroHonorariosCampo[] = []

  if (temParteFixa(h.tipoHonorario)) {
    if (!(h.valorFixo || '').trim()) {
      erros.push({ campo: 'valorFixo', mensagem: 'Informe o valor fixo dos honorários.' })
    }
    if (h.formaPagamento === 'parcelas' || h.formaPagamento === 'entrada_parcelas') {
      const n = parseInt(h.qtdParcelas || '0', 10)
      if (!n || n < 2) {
        erros.push({ campo: 'qtdParcelas', mensagem: 'Informe a quantidade de parcelas (mín. 2).' })
      }
    }
    if (h.formaPagamento === 'entrada_parcelas' && !(h.valorEntrada || '').trim()) {
      erros.push({ campo: 'valorEntrada', mensagem: 'Informe o valor da entrada.' })
    }
  }

  if (temPartePercentual(h.tipoHonorario)) {
    const ativas = h.bases.filter((b) => b.ativo)
    if (ativas.length === 0) {
      erros.push({
        campo: 'bases',
        mensagem: 'Marque ao menos uma base percentual.',
      })
    }
    for (const b of ativas) {
      if (!(b.percentual || '').trim()) {
        erros.push({
          campo: `base_${b.id}`,
          mensagem: `Informe o percentual (${rotuloBase(b.id)}).`,
        })
      }
      if (b.id === 'proveito_economico' && !(b.mesesBeneficio || '').trim()) {
        erros.push({
          campo: 'meses_proveito',
          mensagem: 'Informe a quantidade de meses de benefício considerados.',
        })
      }
    }
  }

  if (h.recurso.ativo) {
    if (!(h.recurso.valor || '').trim()) {
      erros.push({
        campo: 'recurso_valor',
        mensagem: 'Informe o valor ou percentual da majoração em recurso.',
      })
    }
  }

  if (!h.semPrazoEstimado && !(h.prazoMeses || '').trim()) {
    erros.push({ campo: 'prazo', mensagem: 'Informe o prazo estimado ou marque “Sem prazo estimado”.' })
  }

  if (!(h.oabUfTabela || '').trim()) {
    erros.push({ campo: 'oabUfTabela', mensagem: 'Selecione a seccional da tabela OAB.' })
  }

  return erros
}

export function rotuloBase(id: BasePercentualId): string {
  return BASES_PERCENTUAIS_META.find((b) => b.id === id)?.label || id
}

export function rotuloTipoHonorario(tipo: TipoHonorarioNovo): string {
  if (tipo === 'fixo') return 'Fixo'
  if (tipo === 'mesclado') return 'Mesclado (fixo + percentual)'
  return 'Percentual (no êxito / ad exitum)'
}

export function rotuloFormaPagamento(f: FormaPagamentoFixo): string {
  if (f === 'parcelas') return 'Parcelas'
  if (f === 'entrada_parcelas') return 'Entrada + parcelas'
  return 'À vista'
}

export function rotuloFaseRecurso(f: FaseRecurso): string {
  return FASES_RECURSO.find((x) => x.id === f)?.label || f
}

function fmtPct(v: string): string {
  const n = String(v || '').replace(',', '.').trim()
  return n || '[%]'
}

function fmtMoedaTexto(v: string): string {
  const n = parseFloat(String(v || '').replace(',', '.'))
  if (!Number.isFinite(n)) return v || '[valor]'
  return `R$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
}

/** Monta o texto da cláusula de honorários a partir do formulário. */
export function montarClausulaHonorarios(h: HonorariosFormState): string {
  const partes: string[] = []

  if (h.tipoHonorario === 'fixo') {
    partes.push(
      `Os honorários advocatícios contratuais são fixados em ${fmtMoedaTexto(h.valorFixo)}, na modalidade de pagamento ${rotuloFormaPagamento(h.formaPagamento).toLowerCase()}.`,
    )
    partes.push(...textoFormaPagamento(h))
  } else if (h.tipoHonorario === 'percentual') {
    partes.push(
      'Os honorários advocatícios contratuais são devidos somente em caso de êxito (ad exitum), nas bases abaixo:',
    )
    partes.push(...textoBasesPercentuais(h))
  } else {
    partes.push(
      `Os honorários advocatícios contratuais são mesclados: parte fixa de ${fmtMoedaTexto(h.valorFixo)} (${rotuloFormaPagamento(h.formaPagamento).toLowerCase()}) acrescida de percentual(is) devidos somente em caso de êxito, nas bases abaixo.`,
    )
    partes.push(...textoFormaPagamento(h))
    partes.push(...textoBasesPercentuais(h))
  }

  if (temPartePercentual(h.tipoHonorario) && (h.valorMinimo || '').trim()) {
    partes.push(
      `Fica estipulado o valor mínimo a receber de ${fmtMoedaTexto(h.valorMinimo)}: se o percentual apurado resultar em quantia inferior, prevalecerá o mínimo pactuado.`,
    )
  }

  if (h.recurso.ativo && (h.recurso.valor || '').trim()) {
    const maj =
      h.recurso.modo === 'valor_fixo'
        ? fmtMoedaTexto(h.recurso.valor)
        : `${fmtPct(h.recurso.valor)}%`
    partes.push(
      `Em caso de recurso (${rotuloFaseRecurso(h.recurso.fase)}), os honorários serão majorados em ${maj}.`,
    )
  }

  partes.push(
    'Parágrafo único. Os honorários de sucumbência, quando deferidos judicialmente, pertencem exclusivamente ao(à) Advogado(a) e são pagos pela parte vencida, nos termos do art. 23 do Estatuto da Advocacia (Lei nº 8.906/94). Tais verbas NÃO integram a base de cálculo dos honorários contratuais cobrados do(a) Cliente neste instrumento.',
  )

  return partes.join('\n\n')
}

function textoFormaPagamento(h: HonorariosFormState): string[] {
  const out: string[] = []
  if (h.formaPagamento === 'a_vista') {
    out.push(
      (h.datasPagamento || '').trim()
        ? `Pagamento à vista: ${h.datasPagamento.trim()}.`
        : 'Pagamento à vista, nas condições acordadas entre as partes.',
    )
  } else if (h.formaPagamento === 'parcelas') {
    out.push(
      `Pagamento em ${h.qtdParcelas || '[N]'} parcelas${(h.datasPagamento || '').trim() ? `: ${h.datasPagamento.trim()}` : ''}.`,
    )
  } else {
    out.push(
      `Pagamento com entrada de ${fmtMoedaTexto(h.valorEntrada)} e saldo em ${h.qtdParcelas || '[N]'} parcelas${(h.datasPagamento || '').trim() ? `: ${h.datasPagamento.trim()}` : ''}.`,
    )
  }
  return out
}

function textoBasesPercentuais(h: HonorariosFormState): string[] {
  const ativas = h.bases.filter((b) => b.ativo)
  if (!ativas.length) return ['[bases percentuais]']
  return ativas.map((b, i) => {
    if (b.id === 'retroativo') {
      return `${i + 1}) ${fmtPct(b.percentual)}% sobre o retroativo;`
    }
    if (b.id === 'proveito_economico') {
      return `${i + 1}) ${fmtPct(b.percentual)}% do proveito econômico, considerando ${b.mesesBeneficio || '[N]'} meses de benefício;`
    }
    return `${i + 1}) ${fmtPct(b.percentual)}% sobre eventual condenação em danos morais e astreintes;`
  })
}

/**
 * Cláusula de base legal (confiança).
 * // O Fernando deve revisar o texto da cláusula.
 */
export function montarClausulaBaseLegalOab(opts: {
  uf: string
  ano?: number | null
  nomeTabela?: string | null
  itemAplicado?: string | null
}): string {
  const uf = (opts.uf || 'XX').toUpperCase()
  const ano = opts.ano ? String(opts.ano) : 'vigente'
  const nome = opts.nomeTabela?.trim() || `Tabela de Honorários da OAB/${uf}`
  const item = opts.itemAplicado?.trim()
  const refItem = item
    ? ` com referência ao item aplicado: ${item}`
    : ''

  // O Fernando deve revisar o texto da cláusula.
  return (
    `Os honorários advocatícios ora pactuados observam a Lei nº 8.906/94 (Estatuto da Advocacia), ` +
    `arts. 22 a 24, o Código de Ética e Disciplina da OAB, arts. 48 a 50, e a ${nome} vigente (${ano})` +
    `${refItem}.`
  )
}

export function montarClausulaPrazo(h: HonorariosFormState): string {
  if (h.semPrazoEstimado) {
    return (
      'Não há prazo estimado pré-fixado para a tramitação. O presente contrato permanece vigente ' +
      'até o encerramento definitivo da causa ou rescisão, sem prejuízo da continuidade dos serviços ' +
      'enquanto pendente o processo.'
    )
  }
  return (
    `O prazo estimado de tramitação/acompanhamento é de ${h.prazoMeses || '[N]'} meses, ` +
    'sem prejuízo da continuidade dos serviços enquanto pendente a causa, salvo rescisão.'
  )
}

/** Percentuais numéricos ativos (para aviso abaixo da tabela OAB). */
export function percentuaisEscolhidos(h: HonorariosFormState): number[] {
  if (!temPartePercentual(h.tipoHonorario)) return []
  return h.bases
    .filter((b) => b.ativo)
    .map((b) => parseFloat(String(b.percentual).replace(',', '.')))
    .filter((n) => Number.isFinite(n) && n > 0)
}

/** Serializa para form_data / finance meta. */
export function honorariosParaMeta(h: HonorariosFormState) {
  return {
    tipo_honorario: h.tipoHonorario,
    valor_fixo: h.valorFixo || null,
    forma_pagamento: h.formaPagamento,
    qtd_parcelas: h.qtdParcelas || null,
    valor_entrada: h.valorEntrada || null,
    datas_pagamento: h.datasPagamento || null,
    bases: h.bases.filter((b) => b.ativo).map((b) => ({
      id: b.id,
      percentual: b.percentual,
      meses_beneficio: b.mesesBeneficio || null,
    })),
    valor_minimo: h.valorMinimo || null,
    recurso: h.recurso.ativo
      ? {
          modo: h.recurso.modo,
          valor: h.recurso.valor,
          fase: h.recurso.fase,
        }
      : null,
    prazo_meses: h.semPrazoEstimado ? null : h.prazoMeses,
    sem_prazo_estimado: h.semPrazoEstimado,
    oab_uf_tabela: h.oabUfTabela,
    oab_item_aplicado: h.oabItemAplicado || null,
    usar_modelo_pessoal: h.usarModeloPessoal,
    modelo_pessoal_id: h.modeloPessoalId || null,
  }
}
