/**
 * Validação Zod de entrada de API (SEC-2).
 */

import { z } from 'zod'

export const uuidSchema = z.string().uuid()

export const tokenPublicoSchema = z
  .string()
  .min(16)
  .max(200)
  .regex(/^[a-zA-Z0-9_-]+$/)

export const emailSchema = z.string().trim().email().max(254)

export const turnstileTokenSchema = z.string().min(1).max(2048).optional()

export async function parseJsonZod<T>(
  req: Request,
  schema: z.ZodType<T>,
): Promise<
  { ok: true; data: T } | { ok: false; response: Response; error: z.ZodError }
> {
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return {
      ok: false,
      error: new z.ZodError([
        {
          code: 'custom',
          path: [],
          message: 'JSON inválido',
        },
      ]),
      response: Response.json({ error: 'body_invalido', message: 'JSON inválido.' }, { status: 400 }),
    }
  }

  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error,
      response: Response.json(
        {
          error: 'validacao',
          message: 'Dados inválidos.',
          issues: parsed.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        },
        { status: 400 },
      ),
    }
  }
  return { ok: true, data: parsed.data }
}

export function parseQueryZod<T>(
  req: Request,
  schema: z.ZodType<T>,
):
  | { ok: true; data: T }
  | { ok: false; response: Response; error: z.ZodError } {
  const url = new URL(req.url)
  const obj: Record<string, string> = {}
  url.searchParams.forEach((v, k) => {
    obj[k] = v
  })
  const parsed = schema.safeParse(obj)
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error,
      response: Response.json(
        { error: 'validacao', message: 'Parâmetros inválidos.' },
        { status: 400 },
      ),
    }
  }
  return { ok: true, data: parsed.data }
}

export function parseParamsZod<T>(
  params: Record<string, string | undefined>,
  schema: z.ZodType<T>,
):
  | { ok: true; data: T }
  | { ok: false; response: Response; error: z.ZodError } {
  const parsed = schema.safeParse(params)
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error,
      response: Response.json(
        { error: 'validacao', message: 'Parâmetros de rota inválidos.' },
        { status: 400 },
      ),
    }
  }
  return { ok: true, data: parsed.data }
}
