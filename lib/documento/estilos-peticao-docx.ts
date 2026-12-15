/**
 * Mapa de estilos da petição → propriedades DOCX (docx lib).
 * Mantém alinhamento com lib/documento/estilos-peticao.css.
 */

export const ESTILOS_PETICAO_DOCX = {
  corpo: {
    font: 'Times New Roman',
    size: 24, // 12pt
    line: 360, // 1,5 (240 = simples)
    align: 'both' as const,
    indentFirstLine: 709, // ~1,25 cm em DXA
  },
  enderecamento: {
    font: 'Times New Roman',
    size: 24,
    bold: true,
    allCaps: true,
    align: 'both' as const,
  },
  tituloAcao: {
    font: 'Times New Roman',
    size: 26,
    bold: true,
    color: '0A2540',
    align: 'center' as const,
  },
  subtitulo: {
    font: 'Times New Roman',
    size: 22,
    bold: true,
    color: '0A2540',
    align: 'center' as const,
  },
  faixaCapitulo: {
    font: 'Times New Roman',
    size: 22,
    bold: true,
    color: 'FFFFFF',
    shading: '0A2540',
    allCaps: true,
  },
  quadroMeta: {
    borderStyle: 'dashed' as const,
    borderColor: '0A2540',
    borderSize: 12,
    fontSize: 19,
  },
  citacao: {
    font: 'Times New Roman',
    size: 20, // 10pt
    line: 240, // simples
    indentLeft: 2268, // ~4 cm
  },
  margensAbnt: {
    top: 1701, // 3 cm
    left: 1701, // 3 cm
    bottom: 1134, // 2 cm
    right: 1134, // 2 cm
  },
} as const
