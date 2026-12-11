/**
 * OCR/visão para PDF escaneado na clonagem de modelo.
 * Usa Anthropic document vision — só quando o texto extraído é insuficiente.
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_RAPIDO } from '@/lib/ia/models'
import { detectarEscaneado } from '@/lib/anexos/preparar-para-ia'

export async function ocrPdfSeNecessario(opts: {
  buffer: Buffer
  textoExtraido: string
  numPages?: number
}): Promise<{ texto: string; usouOcr: boolean }> {
  const pages = opts.numPages || 1
  if (!detectarEscaneado(opts.textoExtraido, pages)) {
    return { texto: opts.textoExtraido, usouOcr: false }
  }

  const key = process.env.ANTHROPIC_API_KEY
  if (!key) {
    return { texto: opts.textoExtraido, usouOcr: false }
  }

  try {
    const anthropic = new Anthropic({ apiKey: key })
    const msg = await anthropic.messages.create({
      model: MODELO_RAPIDO,
      max_tokens: 8000,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'document',
              source: {
                type: 'base64',
                media_type: 'application/pdf',
                data: opts.buffer.toString('base64'),
              },
            },
            {
              type: 'text',
              text:
                'Extraia TODO o texto legível deste PDF (petição/modelo jurídico brasileiro), ' +
                'preservando a ordem dos parágrafos, títulos e listas. ' +
                'Não resuma. Não invente trechos. Se ilegível, indique [ilegível].',
            },
          ],
        },
      ],
    })
    const texto = msg.content
      .filter((b) => b.type === 'text')
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('\n')
      .trim()
    if (texto.length > (opts.textoExtraido || '').trim().length) {
      return { texto, usouOcr: true }
    }
  } catch (e) {
    console.warn('[ocr-pdf]', e)
  }
  return { texto: opts.textoExtraido, usouOcr: false }
}

export async function carregarDadosEscritorioClonagem(
  supabase: import('@supabase/supabase-js').SupabaseClient,
  userId: string,
  officeId: string | null | undefined,
): Promise<{ escritorioNome: string | null; advogadoNome: string | null; oab: string | null }> {
  const { data: lawyer } = await supabase
    .from('lawyers')
    .select('name, oab_number, oab_uf, office_name, office_id')
    .eq('id', userId)
    .maybeSingle()

  let escritorioNome = lawyer?.office_name || null
  if (officeId || lawyer?.office_id) {
    const { data: office } = await supabase
      .from('offices')
      .select('nome')
      .eq('id', officeId || lawyer?.office_id)
      .maybeSingle()
    if (office?.nome) escritorioNome = office.nome
  }

  const oab =
    lawyer?.oab_number
      ? `${lawyer.oab_number}${lawyer.oab_uf ? `/${lawyer.oab_uf}` : ''}`
      : null

  return {
    escritorioNome,
    advogadoNome: lawyer?.name || null,
    oab,
  }
}
