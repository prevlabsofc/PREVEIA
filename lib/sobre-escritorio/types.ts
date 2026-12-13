/** Dados exibidos no card Sobre (escritório ou autônomo). */

export type SobreCardFonte = 'office' | 'lawyer'

export type SobreCardDados = {
  fonte: SobreCardFonte
  nome: string
  logoUrl: string | null
  slogan: string | null
  texto: string
  areas: string[]
  telefone: string | null
  email: string | null
  endereco: string | null
  exibir: boolean
}

export type SobreLoadResult =
  | { kind: 'card'; dados: SobreCardDados }
  | { kind: 'marple' }
  | { kind: 'error'; message: string }
