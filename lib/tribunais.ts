export interface TribunalPortal {
  sigla: string
  nome: string
  url: string
}

export type TribunalConsulta = {
  nome: string
  url: string
  prefixo: string
  dica: string
}

/**
 * Portais oficiais dos principais tribunais usados no "Acesso rápido"
 * de /processos. Link sempre para a página inicial do portal.
 */
export const TRIBUNAIS_PRINCIPAIS: TribunalPortal[] = [
  { sigla: 'STF', nome: 'Supremo Tribunal Federal', url: 'https://portal.stf.jus.br' },
  { sigla: 'STJ', nome: 'Superior Tribunal de Justiça', url: 'https://www.stj.jus.br' },
  { sigla: 'TRF1', nome: 'Tribunal Regional Federal da 1ª Região', url: 'https://www.trf1.jus.br' },
  { sigla: 'TRF2', nome: 'Tribunal Regional Federal da 2ª Região', url: 'https://www.trf2.jus.br' },
  { sigla: 'TRF3', nome: 'Tribunal Regional Federal da 3ª Região', url: 'https://www.trf3.jus.br' },
  { sigla: 'TRF4', nome: 'Tribunal Regional Federal da 4ª Região', url: 'https://www.trf4.jus.br' },
  { sigla: 'TRF5', nome: 'Tribunal Regional Federal da 5ª Região', url: 'https://www.trf5.jus.br' },
  // TODO-INTEGRACAO Fernando valida URL/consulta pública do TRF6
  { sigla: 'TRF6', nome: 'Tribunal Regional Federal da 6ª Região', url: 'https://www.trf6.jus.br' },
]

/**
 * Lista de tribunais para consulta/deep-link em /processos.
 * Alinhada às opções do formulário de petição/jurisprudência (inclui TRF6).
 * TODO-INTEGRACAO Fernando valida a lista completa e URLs de consulta pública.
 */
export const TRIBUNAIS_CONSULTA: TribunalConsulta[] = [
  { nome: 'STF', url: 'https://portal.stf.jus.br/processos/detalhe.asp?incidente=', prefixo: 'STF', dica: 'Supremo Tribunal Federal' },
  { nome: 'STJ', url: 'https://processo.stj.jus.br/processo/pesquisa/?tipoPesquisa=tipoPesquisaNumeroRegistro&termo=', prefixo: 'STJ', dica: 'Superior Tribunal de Justiça' },
  { nome: 'TRF1', url: 'https://pje.trf1.jus.br/pje/ConsultaPublica/listView.seam?NUMERO_UNICO=', prefixo: 'TRF1', dica: 'Tribunal Regional Federal 1ª Região' },
  { nome: 'TRF2', url: 'https://pje.trf2.jus.br/pje/ConsultaPublica/listView.seam?NUMERO_UNICO=', prefixo: 'TRF2', dica: 'Tribunal Regional Federal 2ª Região (RJ, ES)' },
  { nome: 'TRF3', url: 'https://pje.trf3.jus.br/pje/ConsultaPublica/listView.seam?NUMERO_UNICO=', prefixo: 'TRF3', dica: 'Tribunal Regional Federal 3ª Região (SP, MS)' },
  { nome: 'TRF4', url: 'https://eproc.trf4.jus.br/eproc2trf4/controlador.php?acao=consulta_processual_pesquisa&acao_origem=ir_para_home_gaveta&num_processo=', prefixo: 'TRF4', dica: 'Tribunal Regional Federal 4ª Região (RS, SC, PR)' },
  { nome: 'TRF5', url: 'https://pje.trf5.jus.br/pje/ConsultaPublica/listView.seam?NUMERO_UNICO=', prefixo: 'TRF5', dica: 'Tribunal Regional Federal 5ª Região' },
  // TODO-INTEGRACAO Fernando valida URL PJe/eproc do TRF6
  { nome: 'TRF6', url: 'https://pje.trf6.jus.br/pje/ConsultaPublica/listView.seam?NUMERO_UNICO=', prefixo: 'TRF6', dica: 'Tribunal Regional Federal 6ª Região (MG)' },
  { nome: 'TNU', url: 'https://www.cjf.jus.br/consultas/infojud/processo.php?proc=', prefixo: 'TNU', dica: 'Turma Nacional de Uniformização' },
  { nome: 'CARF', url: 'https://carf.fazenda.gov.br/sincon/public/pages/ConsultarJurisprudencia/listarJurisprudenciaCarf.jsf?numero=', prefixo: 'CARF', dica: 'Conselho Administrativo de Recursos Fiscais' },
]

/** Siglas usadas no select do formulário de jurisprudência/petição. */
export const TRIBUNAIS_FORMULARIO_PETICAO = [
  'STF',
  'STJ',
  'TRF1',
  'TRF2',
  'TRF3',
  'TRF4',
  'TRF5',
  'TRF6',
  'TNU',
] as const
