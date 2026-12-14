/**
 * Marcadores <<<TAG>>> da petição — metadado de bloco no valor salvo.
 * No editor ficam ocultos por padrão; só aparecem com "Mostrar estrutura".
 * Export PDF/DOCX remove/ignora as tags na renderização final.
 */

export const MARCADOR_RE = /<<<\s*([A-Z0-9_]+)\s*>>>/g

/** Tags internas que NÃO devem aparecer no editor nem como divisor. */
export const MARCADORES_OCULTOS = new Set([
  'SM_RURAL_V2',
  'META',
  'END_META',
])

/** Rótulos amigáveis (abertura e fim). */
export const LABEL_MARCADOR: Record<string, string> = {
  SM_RURAL_V2: 'SM Rural v2',
  META: 'Meta',
  END_META: 'Fim · Meta',
  ENDERECO: 'Endereço / juízo',
  END_ENDERECO: 'Fim · Endereço',
  QUALIFICACAO: 'Qualificação',
  END_QUALIFICACAO: 'Fim · Qualificação',
  TITULO: 'Título',
  SUBTITULO: 'Subtítulo',
  END_TITULO: 'Fim · Título',
  EM_FACE: 'Em face do INSS',
  END_EM_FACE: 'Fim · Em face',
  I_PRELIMINARES: 'I · Preliminares',
  END_I: 'Fim · I',
  II_QUADRO: 'II · Quadro fático',
  END_II: 'Fim · II',
  III_SINTESE_ANTES: 'III · Síntese (antes)',
  END_III_ANTES: 'Fim · III antes',
  TIMELINE: 'Linha do tempo',
  END_TIMELINE: 'Fim · Timeline',
  III_SINTESE_DEPOIS: 'III · Síntese (depois)',
  END_III_DEPOIS: 'Fim · III depois',
  IV_PROVAS: 'IV · Das provas',
  END_IV: 'Fim · IV',
  IV_FECHO: 'IV · Fecho',
  END_IV_FECHO: 'Fim · IV fecho',
  V_FUNDAMENTACAO: 'V · Fundamentação',
  END_V: 'Fim · V',
  VI_PEDIDOS: 'VI · Dos pedidos',
  END_VI: 'Fim · VI',
  FECHAMENTO: 'Fechamento',
  END_FECHAMENTO: 'Fim · Fechamento',
  PLANILHA: 'Planilha de cálculo',
  END_PLANILHA: 'Fim · Planilha',
  CLOSING: 'Fecho',
  END_CLOSING: 'Fim · Fecho',
  // Projeção Seguro-Defeso
  SD_ENDERECO: 'Endereçamento',
  SD_QUALIFICACAO: 'Qualificação',
  SD_TITULO: 'Título da ação',
  SD_EM_FACE: 'Em face',
  SD_PEDIDOS_INTRO: 'Introdução dos pedidos',
  SD_VALOR_CAUSA: 'Valor da causa',
  SD_FECHAMENTO: 'Fechamento',
  SD_LOCAL_DATA: 'Local e data',
  SD_ESCRITORIO: 'Escritório',
  SD_LOCK_ENTREVISTA: 'Texto do advogado — entrevista (não editável pela IA)',
  SD_LOCK_TESES: 'Texto do advogado — teses (não editável pela IA)',
  SD_LOCK_SINTESE: 'Texto do advogado — síntese (não editável pela IA)',
}

/**
 * Remove bloco <<<META>>>…<<<END_META>>> e linhas internas
 * (tipo_acao, juizo_digital, prioridade_*) do texto exibido/exportado.
 */
export function filtrarMetadadosInternosPeticao(text: string): string {
  let s = String(text || '')
  s = s.replace(/<<<\s*META\s*>>>[\s\S]*?<<<\s*END_META\s*>>>/gi, '')
  s = s.replace(/<<<\s*SM_RURAL_V2\s*>>>/gi, '')
  // Linhas soltas de metadado (caso o bloco META tenha vazado)
  s = s.replace(/^\s*tipo_acao\s*:\s*.+$/gim, '')
  s = s.replace(/^\s*juizo_digital\s*:\s*.+$/gim, '')
  s = s.replace(/^\s*prioridade_(idoso|deficiente|menor)\s*:\s*.+$/gim, '')
  s = s.replace(/\n{3,}/g, '\n\n')
  return s.trim()
}

export function marcadorVisivelNoEditor(tag: string): boolean {
  const key = tag.replace(/^\//, '').toUpperCase()
  if (MARCADORES_OCULTOS.has(key)) return false
  if (key.startsWith('END_') && MARCADORES_OCULTOS.has(key.slice(4))) return false
  return true
}

export function labelMarcador(tag: string): string {
  const key = tag.replace(/^\//, '').toUpperCase()
  if (LABEL_MARCADOR[key]) return LABEL_MARCADOR[key]
  // SD_SUB_I_2 / SD_P_VI_3 → rótulos curtos só na UI "Mostrar estrutura"
  const sdBloco = key.match(/^SD_(SUB|P|CIT|SECAO)_([A-Z0-9]+)_(\d+)$/)
  if (sdBloco) {
    const tipo =
      sdBloco[1] === 'SUB'
        ? 'Subtítulo'
        : sdBloco[1] === 'CIT'
          ? 'Citação'
          : sdBloco[1] === 'SECAO'
            ? 'Seção'
            : 'Parágrafo'
    return `${tipo} ${sdBloco[2]} · ${sdBloco[3]}`
  }
  if (key.startsWith('SD_SECAO_')) {
    return `Seção ${key.slice('SD_SECAO_'.length)}`
  }
  return key.replace(/_/g, ' ')
}

export type SegmentoPeticao =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'marcador'; tag: string; raw: string }

/** Parte o texto em segmentos de texto livre e marcadores. */
export function segmentarPeticao(value: string): SegmentoPeticao[] {
  const out: SegmentoPeticao[] = []
  const re = /<<<\s*([A-Z0-9_]+)\s*>>>/gi
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(value)) !== null) {
    if (m.index > last) {
      out.push({ tipo: 'texto', texto: value.slice(last, m.index) })
    }
    out.push({ tipo: 'marcador', tag: m[1].toUpperCase(), raw: m[0] })
    last = m.index + m[0].length
  }
  if (last < value.length) {
    out.push({ tipo: 'texto', texto: value.slice(last) })
  }
  if (out.length === 0) {
    out.push({ tipo: 'texto', texto: value })
  }
  return out
}

/**
 * Segmentos para UI do editor: oculta META/SM_RURAL_V2 e o corpo do META
 * (tipo_acao, juizo_digital…), mas `remontarPeticao` dos segmentos originais
 * preserva os metadados no valor salvo.
 */
export function segmentarPeticaoParaEditor(value: string): SegmentoPeticao[] {
  const segs = segmentarPeticao(value)
  const out: SegmentoPeticao[] = []
  let ocultarAteEndMeta = false
  for (const seg of segs) {
    if (seg.tipo === 'marcador') {
      const tag = seg.tag.toUpperCase()
      if (tag === 'META') {
        ocultarAteEndMeta = true
        continue
      }
      if (tag === 'END_META') {
        ocultarAteEndMeta = false
        continue
      }
      if (!marcadorVisivelNoEditor(tag)) continue
      if (ocultarAteEndMeta) continue
      out.push(seg)
      continue
    }
    if (ocultarAteEndMeta) continue
    // Linhas soltas de metadado (bloco META já aberto/fechado irregular)
    const texto = seg.texto
      .replace(/^\s*tipo_acao\s*:\s*.+$/gim, '')
      .replace(/^\s*juizo_digital\s*:\s*.+$/gim, '')
      .replace(/^\s*prioridade_(idoso|deficiente|menor)\s*:\s*.+$/gim, '')
    out.push({ tipo: 'texto', texto })
  }
  if (out.length === 0) out.push({ tipo: 'texto', texto: '' })
  return out
}

/** Remonta o texto a partir dos segmentos (marcadores canônicos). */
export function remontarPeticao(segmentos: SegmentoPeticao[]): string {
  return segmentos
    .map((s) => (s.tipo === 'marcador' ? `<<<${s.tag}>>>` : s.texto))
    .join('')
}

/** True se a posição do caret está sobre um marcador (para impedir apagar). */
export function intervaloCobreMarcador(
  value: string,
  start: number,
  end: number,
): boolean {
  const re = /<<<\s*[A-Z0-9_]+\s*>>>/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(value)) !== null) {
    const a = m.index
    const b = m.index + m[0].length
    if (start < b && end > a) return true
  }
  return false
}
