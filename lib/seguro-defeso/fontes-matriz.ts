/**
 * Fontes oficiais da matriz Seguro-Defeso (V3).
 * Usar no cartão "Fontes" do fluxo SD — nunca Lei 8.213 genérica.
 */

import type { FonteJuridica } from '@/lib/fontes-juridicas'

/** Normas citadas na matriz / montar-conteudo / instruções V2. */
export const FONTES_MATRIZ_SEGURO_DEFESO: FonteJuridica[] = [
  {
    id: 'lei-10779-2003',
    label: 'Lei nº 10.779/2003',
    descricao: 'Seguro-desemprego do pescador artesanal',
    orgao: 'Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/leis/2003/l10.779.htm',
  },
  {
    id: 'lei-15265-2025',
    label: 'Lei nº 15.265/2025',
    descricao: 'Alterações do regime do seguro-defeso',
    orgao: 'Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15265.htm',
    busca: true,
  },
  {
    id: 'lei-15399-2026',
    label: 'Lei nº 15.399/2026',
    descricao: 'REAP e transição 2025/2026',
    orgao: 'Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/lei/l15399.htm',
  },
  {
    id: 'res-codefat-1027-2025',
    label: 'Resolução CODEFAT/MTE nº 1.027/2025',
    descricao: 'Valor, parcelas e procedimento do benefício',
    orgao: 'CODEFAT/MTE',
    url: 'https://www.lexml.gov.br/busca/search?keyword=CODEFAT%201027%202025',
    busca: true,
  },
  {
    id: 'ato-senado-67-2025',
    label: 'Ato Declaratório nº 67/2025 (Senado)',
    descricao: 'Fonte oficial citada na matriz',
    orgao: 'Senado Federal',
    url: 'https://legis.senado.leg.br/norma/41564758',
  },
]

/** Cartão de fontes do fluxo SD: só a matriz; vazio → não mostrar. */
export function fontesCartaoSeguroDefeso(): FonteJuridica[] {
  return FONTES_MATRIZ_SEGURO_DEFESO.slice()
}
