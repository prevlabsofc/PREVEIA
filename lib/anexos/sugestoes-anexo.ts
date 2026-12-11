/**
 * Chips de sugestão ao anexar no chat IA.
 * Detecta tipo pelo conteúdo (não só pela extensão) e monta pedidos prontos.
 */

import type { AnexoKind, PendingAttachment } from '@/lib/anexos/types'

export type CategoriaAnexoSugestao =
  | 'docx_modelo'
  | 'pdf_peticao'
  | 'pdf_documento_cliente'
  | 'planilha'
  | 'imagem'
  | 'outro'

export type ChipSugestaoAnexo = {
  id: string
  label: string
  /** Texto enviado ao chat ao tocar no chip. */
  prompt: string
}

const AVISO_PDF_CLONE =
  'Para uma cópia idêntica, envie o arquivo em Word (.docx). Com PDF eu monto um modelo parecido para você revisar.'

export const MSG_PDF_CLONAGEM = AVISO_PDF_CLONE

const KEYWORDS_PETICAO =
  /\b(excelent[ií]ssim[oa]|peti[cç][aã]o|procura[cç][aã]o|requerente|requerido|merit[ií]ssim[oa]|ju[ií]zo|vara\s+federal|endere[cç]amento|dos\s+fatos|do\s+direito|pedidos?)\b/i

const KEYWORDS_DOC_CLIENTE =
  /\b(cnis|nit\b|pispasep|certid[aã]o|laudo|rg\b|cnh\b|comprovante\s+de\s+resid[eê]ncia|extrato\s+do\s+inss|carteira\s+de\s+trabalho|ctps|hiscre|carta\s+de\s+concess[aã]o)\b/i

export function classificarAnexoPorConteudo(opts: {
  kind: AnexoKind
  name: string
  texto?: string | null
}): CategoriaAnexoSugestao {
  const { kind, name, texto } = opts
  const t = (texto || '').slice(0, 8000)
  const lowerName = name.toLowerCase()

  if (kind === 'docx' || kind === 'doc') return 'docx_modelo'
  if (kind === 'xlsx' || kind === 'xls' || kind === 'csv') return 'planilha'
  if (kind === 'image') return 'imagem'

  if (kind === 'pdf') {
    if (KEYWORDS_DOC_CLIENTE.test(t) || KEYWORDS_DOC_CLIENTE.test(lowerName)) {
      // Se também parece petição forte, prioriza petição
      if (KEYWORDS_PETICAO.test(t) && !/\bcnis\b/i.test(t)) return 'pdf_peticao'
      return 'pdf_documento_cliente'
    }
    if (KEYWORDS_PETICAO.test(t) || KEYWORDS_PETICAO.test(lowerName)) {
      return 'pdf_peticao'
    }
    // Pouco texto → provavelmente escaneado / petição a clonar
    const limpo = t.replace(/\s+/g, ' ').trim()
    if (limpo.length < 80) return 'pdf_peticao'
    return 'pdf_peticao'
  }

  return 'outro'
}

export function chipsParaCategoria(cat: CategoriaAnexoSugestao): ChipSugestaoAnexo[] {
  switch (cat) {
    case 'docx_modelo':
      return [
        {
          id: 'avaliar',
          label: 'Avaliar',
          prompt: 'Avaliar',
        },
        {
          id: 'clonar',
          label: 'Clonar este modelo',
          prompt: 'Clonar este modelo anexado e salvar em Meus modelos.',
        },
        {
          id: 'preencher',
          label: 'Preencher para um cliente',
          prompt: 'Use o modelo anexado e preencha para um cliente.',
        },
        {
          id: 'revisar',
          label: 'Revisar o texto',
          prompt: 'Revise o texto do documento anexado e aponte o que melhorar.',
        },
        {
          id: 'resumir',
          label: 'Resumir',
          prompt: 'Resuma o documento anexado em pontos objetivos.',
        },
      ]
    case 'pdf_peticao':
      return [
        {
          id: 'avaliar',
          label: 'Avaliar',
          prompt: 'Avaliar',
        },
        {
          id: 'criar_modelo_pdf',
          label: 'Criar modelo a partir deste PDF',
          prompt: 'Criar modelo a partir deste PDF.',
        },
        {
          id: 'extrair_cliente',
          label: 'Extrair dados do cliente',
          prompt: 'Extraia os dados do cliente deste PDF.',
        },
        {
          id: 'resumir',
          label: 'Resumir',
          prompt: 'Resuma este PDF em pontos objetivos.',
        },
        {
          id: 'faltando',
          label: 'Verificar se falta algo',
          prompt: 'Verifique se falta algo neste documento e liste o que completar.',
        },
      ]
    case 'pdf_documento_cliente':
      return [
        {
          id: 'extrair_cadastro',
          label: 'Extrair dados para o cadastro',
          prompt: 'Extraia os dados deste documento para o cadastro do cliente.',
        },
        {
          id: 'nova_peticao',
          label: 'Usar numa nova petição',
          prompt: 'Use os dados deste documento numa nova petição.',
        },
        {
          id: 'resumir',
          label: 'Resumir',
          prompt: 'Resuma este documento do cliente.',
        },
      ]
    case 'planilha':
      return [
        {
          id: 'cadastrar_lista',
          label: 'Cadastrar clientes desta lista',
          prompt: 'Cadastrar clientes desta lista anexada.',
        },
      ]
    case 'imagem':
      return [
        {
          id: 'ler_foto',
          label: 'Ler o documento da foto',
          prompt: 'Leia o documento da foto anexada e extraia os dados úteis.',
        },
      ]
    default:
      return [
        {
          id: 'resumir',
          label: 'Resumir',
          prompt: 'Resuma o arquivo anexado.',
        },
      ]
  }
}

/** Une chips dos anexos pendentes (primeira categoria dominante + união sem duplicar). */
export function montarChipsSugestaoAnexos(
  items: Array<Pick<PendingAttachment, 'kind' | 'name'> & { texto?: string | null }>,
): ChipSugestaoAnexo[] {
  if (!items.length) return []
  const seen = new Set<string>()
  const out: ChipSugestaoAnexo[] = []
  for (const item of items) {
    const cat = classificarAnexoPorConteudo({
      kind: item.kind,
      name: item.name,
      texto: item.texto,
    })
    for (const chip of chipsParaCategoria(cat)) {
      if (seen.has(chip.id)) continue
      seen.add(chip.id)
      out.push(chip)
    }
  }
  return out
}

/** Lê trecho de texto no browser (PDF via API ou DOCX via mammoth-like zip é pesado — usa nome + peek UTF-8). */
export async function peekTextoAnexoCliente(file: File): Promise<string> {
  const name = file.name.toLowerCase()
  try {
    if (name.endsWith('.txt') || name.endsWith('.csv')) {
      return (await file.text()).slice(0, 12000)
    }
    if (name.endsWith('.docx')) {
      // Marcadores OOXML no zip — pega strings UTF-8 úteis
      const buf = await file.arrayBuffer()
      const raw = new TextDecoder('utf-8', { fatal: false }).decode(buf)
      return raw
        .replace(/[^\x09\x0A\x0D\x20-\x7E\u00C0-\u024F]/g, ' ')
        .replace(/\s+/g, ' ')
        .slice(0, 8000)
    }
    if (name.endsWith('.pdf')) {
      // Sem pdf.js no client: usa nome; classificação fina no servidor se necessário
      return file.name
    }
  } catch {
    /* ignore */
  }
  return file.name
}
