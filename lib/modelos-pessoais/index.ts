/** Exports públicos — evite importar módulos Node (pdf-parse/docx) em Client Components.
 *  No cliente: importe de `@/lib/modelos-pessoais/tipos` ou `@/lib/modelos-pessoais/client`.
 *  No servidor/API: pode importar deste barrel ou dos módulos específicos.
 */

export * from './tipos'
export * from './repositorio'
export { montarMapaVariaveis } from '@/lib/modelos/substituir'

// Server-only (não reexportar no barrel usado por client):
// './clonar', './docx-texto', './gerar-docx', './detectar-variaveis'
