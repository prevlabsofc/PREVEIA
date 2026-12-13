import { z } from 'zod'

export const SOBRE_SLOGAN_MAX = 80
export const SOBRE_TEXTO_MAX = 1500
export const SOBRE_AREAS_MAX = 8
export const SOBRE_AREA_ITEM_MAX = 40

const areaItem = z
  .string()
  .trim()
  .min(1)
  .max(SOBRE_AREA_ITEM_MAX)

export const sobreEscritorioSchema = z.object({
  sobre_slogan: z
    .string()
    .trim()
    .max(SOBRE_SLOGAN_MAX)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  sobre_texto: z
    .string()
    .trim()
    .max(SOBRE_TEXTO_MAX)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  sobre_areas: z
    .array(areaItem)
    .max(SOBRE_AREAS_MAX)
    .default([])
    .transform((arr) => {
      const seen = new Set<string>()
      const out: string[] = []
      for (const a of arr) {
        const k = a.toLowerCase()
        if (seen.has(k)) continue
        seen.add(k)
        out.push(a)
        if (out.length >= SOBRE_AREAS_MAX) break
      }
      return out
    }),
  sobre_exibir: z.boolean().default(true),
})

export type SobreEscritorioInput = z.input<typeof sobreEscritorioSchema>
export type SobreEscritorioParsed = z.output<typeof sobreEscritorioSchema>

export function parseSobreEscritorio(
  raw: unknown,
): { ok: true; data: SobreEscritorioParsed } | { ok: false; error: string } {
  const r = sobreEscritorioSchema.safeParse(raw)
  if (!r.success) {
    const first = r.error.issues[0]
    return {
      ok: false,
      error: first?.message || 'Dados do Sobre inválidos.',
    }
  }
  return { ok: true, data: r.data }
}
