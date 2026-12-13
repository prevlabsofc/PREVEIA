export {
  SOBRE_SLOGAN_MAX,
  SOBRE_TEXTO_MAX,
  SOBRE_AREAS_MAX,
  SOBRE_AREA_ITEM_MAX,
  parseSobreEscritorio,
  sobreEscritorioSchema,
} from '@/lib/sobre-escritorio/schema'
export {
  carregarSobreParaLogo,
  cardDeFormPreview,
  SOBRE_LOAD_TIMEOUT_MS,
} from '@/lib/sobre-escritorio/carregar'
export { formatarEnderecoSobre } from '@/lib/sobre-escritorio/formatar-endereco'
export type {
  SobreCardDados,
  SobreCardFonte,
  SobreLoadResult,
} from '@/lib/sobre-escritorio/types'
