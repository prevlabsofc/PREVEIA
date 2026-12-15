/** Conteúdo persistido de um modelo de preenchimento de formulário. */
export type ConteudoModeloPreenchimento = {
  textos: Record<string, string>
  marcacoes: Record<string, string | string[] | boolean>
}

export type ModeloPreenchimentoRow = {
  id: string
  office_id: string
  autor_id: string
  tipo_peca: string
  nome: string
  conteudo: ConteudoModeloPreenchimento
  padrao: boolean
  compartilhado: boolean
  created_at: string
  updated_at: string
}

export type ModeloPreenchimentoListItem = Pick<
  ModeloPreenchimentoRow,
  'id' | 'nome' | 'tipo_peca' | 'padrao' | 'compartilhado' | 'autor_id' | 'updated_at'
>