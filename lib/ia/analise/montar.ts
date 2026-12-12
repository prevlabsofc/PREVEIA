/**
 * Monta o parecer final a partir dos blocos híbridos.
 */

import type { PartesAnaliseHibrida } from './tipos'

export function montarTextoAnaliseHibrida(partes: PartesAnaliseHibrida): string {
  return [
    '# PARECER TÉCNICO — ANÁLISE PREVIDENCIÁRIA (modo híbrido)',
    '',
    '## 1. CÁLCULOS (código)',
    partes.calculos.trim(),
    '',
    '## 2. HISTÓRICO, VÍNCULOS E DOCUMENTOS',
    partes.descritivo.trim(),
    '',
    '## 3. JUÍZO JURÍDICO',
    partes.juizo.trim(),
  ].join('\n')
}
