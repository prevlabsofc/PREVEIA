/**
 * Confronta o formulário atual com os grupos mínimos do Anexo V2 §6
 * ("6. Dados necessários ao futuro questionário").
 * Não inventa colunas de banco — só lista ausências no formulário (UI/formData).
 *
 * Rótulos = texto do anexo (sem inventar).
 * Sem destino na petição/folha → só relatório + // TODO-INTEGRACAO.
 */

export type DestinoCampoQuestionario =
  | 'folha'
  | 'peticao'
  | 'relatorio'
  /** Sem placeholder/texto ainda — só relatório. */
  | 'pendente_integracao'

export type CampoQuestionarioAnexo = {
  /** Chave no formData. */
  key: string
  /** Texto do Anexo §6 (rótulo exibido). */
  label: string
  /** Grupo do §6. */
  grupo:
    | 'Identificação e representação'
    | 'Registros e provas'
    | 'Histórico'
    | 'Procedimento'
    | 'Perfil territorial e laboral'
    | 'Entrevista'
  destino: DestinoCampoQuestionario
}

/** Campos já cobertos pelo FormularioSeguroDefeso / DadosSeguroDefeso. */
const COBERTOS: string[] = [
  'nome',
  'nacionalidade',
  'estado_civil',
  'profissao',
  'nascido_a (gênero gramatical)',
  'nascimento',
  'rg',
  'cpf',
  'endereco_completo',
  'municipio_comunidade',
  'subsecao_judiciaria',
  'colonia',
  'anos_colonia',
  'data_cei / anos_cei',
  'numero_rgp / data_rgp / anos_rgp',
  'data_certificado_mpa',
  'data_cadunico',
  'anos_domicilio_eleitoral / data_domicilio_eleitoral',
  'periodos_beneficios_anteriores',
  'data_extrato_portal',
  'numero_parcelas_ciclo_anterior / valores (opcional)',
  'valor_ja_recebido (ciclo discutido)',
  'protocolo',
  'der',
  'data_indeferimento',
  'houve_recurso / numero_recurso / data_recurso / data_decisao_recursal',
  'tem_notificacao_orcamentaria / data_notificacao_orcamentaria',
  'variante_33 / justificativa_33 / municipio_uf_eleitoral / nome_comunidade',
  'variante_34 / data_fim_vinculo / data_retorno',
  'perfil_compreensao',
  'entrevista_integral',
  'teses_individualizadas',
  'sintese_respostas_favoraveis',
  'complemento_territorial',
  'percentual_honorarios',
  'figura_01 / figura_02 (prints administrativos)',
  'perfil_escolaridade / poderes_procuracao / sintese_indeferimentos (folha)',
  'prova_* (flags do quadro 05 da folha)',
  // Anexo §6 — agora no formulário (opcionais):
  'comunidade',
  'procuracao / contrato / situacao_economica',
  'reap / data_reap / daes / data_daes',
  'questionario_judicial / data_questionario_judicial',
  'cnis_ctps / biometria / data_biometria',
  'documentacao_eleitoral / residencia / provas_adicionais',
  'documentos_apresentados / motivo_efetivo_negativa',
  'outras_atividades_rendas',
  'comparecimento_entrevista / perfil_alfabetizacao',
  'confirmacao_eletronica / auxilio_terceiros_entrevista / acesso_digital',
]

/**
 * Campos do Anexo §6 expostos no formulário (opcionais).
 * Destino `pendente_integracao` → só relatório até ligar na peça/folha.
 */
export const CAMPOS_QUESTIONARIO_ANEXO_V2: CampoQuestionarioAnexo[] = [
  // Identificação e representação
  {
    key: 'comunidade',
    label: 'comunidade',
    grupo: 'Identificação e representação',
    // TODO-INTEGRACAO: usar comunidade separada de município/UF na qualificação da petição.
    destino: 'pendente_integracao',
  },
  {
    key: 'procuracao',
    label: 'procuração',
    grupo: 'Identificação e representação',
    destino: 'folha',
  },
  {
    key: 'contrato',
    label: 'contrato',
    grupo: 'Identificação e representação',
    destino: 'folha',
  },
  {
    key: 'situacao_economica',
    label: 'situação econômica',
    grupo: 'Identificação e representação',
    // TODO-INTEGRACAO: gratuidade hoje é texto fixo da matriz — ligar este campo.
    destino: 'pendente_integracao',
  },
  // Registros e provas
  {
    key: 'reap',
    label: 'REAP',
    grupo: 'Registros e provas',
    destino: 'folha',
  },
  {
    key: 'data_reap',
    label: 'REAP (data)',
    grupo: 'Registros e provas',
    destino: 'folha',
  },
  {
    key: 'daes',
    label: 'DAEs',
    grupo: 'Registros e provas',
    destino: 'folha',
  },
  {
    key: 'data_daes',
    label: 'DAEs (data)',
    grupo: 'Registros e provas',
    destino: 'folha',
  },
  {
    key: 'questionario_judicial',
    label: 'questionário judicial',
    grupo: 'Registros e provas',
    // TODO-INTEGRACAO: flag/juntada do questionário judicial na peça.
    destino: 'pendente_integracao',
  },
  {
    key: 'data_questionario_judicial',
    label: 'questionário judicial (data)',
    grupo: 'Registros e provas',
    destino: 'pendente_integracao',
  },
  {
    key: 'cnis_ctps',
    label: 'CNIS/CTPS',
    grupo: 'Registros e provas',
    destino: 'folha',
  },
  {
    key: 'biometria',
    label: 'biometria',
    grupo: 'Registros e provas',
    // TODO-INTEGRACAO: flag/juntada de biometria na peça/folha.
    destino: 'pendente_integracao',
  },
  {
    key: 'data_biometria',
    label: 'biometria (data)',
    grupo: 'Registros e provas',
    destino: 'pendente_integracao',
  },
  {
    key: 'documentacao_eleitoral',
    label: 'documentação eleitoral',
    grupo: 'Registros e provas',
    destino: 'folha',
  },
  {
    key: 'residencia',
    label: 'residência',
    grupo: 'Registros e provas',
    // TODO-INTEGRACAO: comprovante de residência (flag/juntada) além do endereço.
    destino: 'pendente_integracao',
  },
  {
    key: 'provas_adicionais',
    label: 'provas adicionais com datas',
    grupo: 'Registros e provas',
    // TODO-INTEGRACAO: lista livre de provas adicionais na folha/peça.
    destino: 'pendente_integracao',
  },
  // Procedimento
  {
    key: 'documentos_apresentados',
    label: 'documentos apresentados',
    grupo: 'Procedimento',
    // TODO-INTEGRACAO: lista de documentos do procedimento administrativo.
    destino: 'pendente_integracao',
  },
  {
    key: 'motivo_efetivo_negativa',
    label: 'motivo efetivo da negativa',
    grupo: 'Procedimento',
    destino: 'folha',
  },
  // Perfil territorial e laboral
  {
    key: 'outras_atividades_rendas',
    label: 'outras atividades ou rendas relevantes',
    grupo: 'Perfil territorial e laboral',
    // TODO-INTEGRACAO: alimentar teses de renda/ocupação na petição.
    destino: 'pendente_integracao',
  },
  // Entrevista
  {
    key: 'comparecimento_entrevista',
    label: 'comparecimento',
    grupo: 'Entrevista',
    // TODO-INTEGRACAO: ajustar pedidos/capítulo VII conforme comparecimento.
    destino: 'pendente_integracao',
  },
  {
    key: 'perfil_alfabetizacao',
    label: 'perfil de alfabetização',
    grupo: 'Entrevista',
    // TODO-INTEGRACAO: distinto de perfil_compreensao — cap. 6.3/6.4.
    destino: 'pendente_integracao',
  },
  {
    key: 'confirmacao_eletronica',
    label: 'confirmação eletrônica',
    grupo: 'Entrevista',
    // TODO-INTEGRACAO: quando conhecida, na seção de entrevista.
    destino: 'pendente_integracao',
  },
  {
    key: 'auxilio_terceiros_entrevista',
    label: 'auxílio de terceiros',
    grupo: 'Entrevista',
    // TODO-INTEGRACAO: quando conhecido, na seção de entrevista.
    destino: 'pendente_integracao',
  },
  {
    key: 'acesso_digital',
    label: 'acesso digital',
    grupo: 'Entrevista',
    // TODO-INTEGRACAO: limitações de transporte e internet quando conhecidos.
    destino: 'pendente_integracao',
  },
]

/**
 * Itens do Anexo §6 ainda sem campo dedicado no formulário.
 * (Vazio após inclusão dos grupos do §6 — integração na peça pode restar.)
 */
export const CAMPOS_QUESTIONARIO_FALTANTES: string[] = []

export function listarCamposQuestionarioCobertos(): string[] {
  return [...COBERTOS]
}

export function listarCamposQuestionarioFaltantes(): string[] {
  return [...CAMPOS_QUESTIONARIO_FALTANTES]
}

export function listarCamposQuestionarioAnexo(): CampoQuestionarioAnexo[] {
  return [...CAMPOS_QUESTIONARIO_ANEXO_V2]
}

/** Flags sim/não: vazio = opcional (inferência), não bloqueia. */
const KEYS_FLAG = new Set([
  'reap',
  'daes',
  'cnis_ctps',
  'documentacao_eleitoral',
  'questionario_judicial',
  'biometria',
  'residencia',
  'comparecimento_entrevista',
])

/** Datas satélite de flags: não bloqueiam sozinhas. */
const KEYS_DATA_OPCIONAL = new Set([
  'data_reap',
  'data_daes',
  'data_questionario_judicial',
  'data_biometria',
])

/** Campos do §6 vazios → rótulos para prévia [PENDENTE] (todos os grupos). */
export function pendenciasQuestionarioDoForm(
  form: Record<string, string>,
): string[] {
  const out: string[] = []
  for (const c of CAMPOS_QUESTIONARIO_ANEXO_V2) {
    const v = String(form[c.key] || '').trim()
    if (!v) out.push(c.label)
  }
  return out
}

/**
 * Só campos com destino folha/petição que bloqueiam confirmação se vazios.
 * Flags/datas opcionais e `pendente_integracao` ficam de fora.
 */
export function pendenciasQuestionarioBloqueantesDoForm(
  form: Record<string, string>,
): string[] {
  const out: string[] = []
  for (const c of CAMPOS_QUESTIONARIO_ANEXO_V2) {
    if (c.destino === 'pendente_integracao') continue
    if (KEYS_FLAG.has(c.key) || KEYS_DATA_OPCIONAL.has(c.key)) continue
    const v = String(form[c.key] || '').trim()
    // Fallbacks já cobertos pela folha (poderes / síntese / contrato padrão)
    if (c.key === 'procuracao' && String(form.poderes_procuracao || '').trim()) {
      continue
    }
    if (
      c.key === 'motivo_efetivo_negativa' &&
      String(form.sintese_indeferimentos || '').trim()
    ) {
      continue
    }
    // Contrato: folha já aplica padrão de honorários se vazio — não bloqueia.
    if (c.key === 'contrato') continue
    if (!v) out.push(c.label)
  }
  return out
}

/** Campos sem destino na peça/folha ainda (só relatório, não bloqueia). */
export function avisosCamposSemDestinoDoForm(
  form: Record<string, string>,
): string[] {
  const out: string[] = []
  for (const c of CAMPOS_QUESTIONARIO_ANEXO_V2) {
    if (c.destino !== 'pendente_integracao') continue
    const v = String(form[c.key] || '').trim()
    if (!v) {
      out.push(`[PENDENTE: ${c.label}] — sem destino na petição/folha ainda`)
    }
  }
  return out
}
