/**
 * Confronta o formulário atual com os grupos mínimos do Anexo V2 §6.
 * Não inventa colunas de banco — só lista ausências no formulário (UI/formData).
 */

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
]

/**
 * Itens do Anexo §6 que ainda NÃO têm campo dedicado no formulário.
 * (Representação/contrato/provas opcionais e detalhes da entrevista.)
 */
export const CAMPOS_QUESTIONARIO_FALTANTES: string[] = [
  'procuração (existência/poderes — folha usa texto livre se informado)',
  'contrato de honorários (existência/validade além do % opcional)',
  'situação econômica (gratuidade — hoje texto fixo da matriz)',
  'comunidade como campo separado de município/UF',
  'REAP 2025 (flag/data de juntada)',
  'DAEs (flag/datas de juntada)',
  'questionário judicial (flag/juntada)',
  'CNIS/CTPS (flag explícita de juntada — hoje só variante 3.4)',
  'biometria (flag/juntada)',
  'documentação eleitoral (flag/juntada além das datas)',
  'comprovante de residência (flag/juntada)',
  'provas adicionais (lista livre com datas)',
  'documentos apresentados no procedimento administrativo (lista)',
  'motivo efetivo da negativa (além da síntese livre da folha)',
  'outras atividades ou rendas relevantes',
  'comparecimento à entrevista (sim/não/modalidade)',
  'perfil de alfabetização (analfabetismo / funcional / outro — distinto de perfil_compreensao)',
  'confirmação eletrônica (quando conhecida)',
  'auxílio de terceiros na entrevista (quando conhecido)',
  'acesso digital / limitações de transporte e internet (quando conhecidos)',
]

export function listarCamposQuestionarioCobertos(): string[] {
  return [...COBERTOS]
}

export function listarCamposQuestionarioFaltantes(): string[] {
  return [...CAMPOS_QUESTIONARIO_FALTANTES]
}
