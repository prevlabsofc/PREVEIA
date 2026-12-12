import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import Anthropic from '@anthropic-ai/sdk'
import {
  parseItensJson,
  rowParaOabTabela,
  UFS_BRASIL,
} from '@/lib/contratos/oab-tabelas'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { MODELO_RAPIDO } from '@/lib/ia/models'
import type { Database } from '@/lib/supabase/database.types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

async function supabaseFromCookies() {
  const cookieStore = await cookies()
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll() {},
      },
    },
  )
}

const PROMPT = `Você analisa o PDF da Tabela de Honorários de uma seccional da OAB.

Extraia itens de Direito Previdenciário (judicial e administrativo).

JSON puro:
{
  "ano": 2024,
  "nome": "nome da tabela",
  "itens": [
    {
      "nome": "...",
      "ambito": "judicial|administrativo|ambos",
      "valor_minimo": null,
      "percentual_minimo": null,
      "codigo": null,
      "observacao": null
    }
  ]
}`

function extrairJson(texto: string): Record<string, unknown> | null {
  const limpo = texto.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')
  try {
    return JSON.parse(limpo) as Record<string, unknown>
  } catch {
    const m = limpo.match(/\{[\s\S]*\}/)
    if (!m) return null
    try {
      return JSON.parse(m[0]) as Record<string, unknown>
    } catch {
      return null
    }
  }
}

/** POST multipart: uf + file (PDF) */
export async function POST(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: 'IA indisponível' }, { status: 503 })
  }

  const form = await req.formData()
  const uf = String(form.get('uf') || '')
    .toUpperCase()
    .trim()
  const file = form.get('file')

  if (!UFS_BRASIL.includes(uf as (typeof UFS_BRASIL)[number])) {
    return NextResponse.json({ error: 'UF inválida' }, { status: 400 })
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Envie o PDF da tabela' }, { status: 400 })
  }
  if (file.size > 12 * 1024 * 1024) {
    return NextResponse.json({ error: 'PDF muito grande (máx. 12 MB)' }, { status: 400 })
  }

  const buf = Buffer.from(await file.arrayBuffer())
  const b64 = buf.toString('base64')

  try {
    const response = await anthropic.messages.create({
      model: MODELO_RAPIDO,
      max_tokens: 3000,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'document',
              source: {
                type: 'base64',
                media_type: 'application/pdf',
                data: b64,
              },
            },
            {
              type: 'text',
              text: `${PROMPT}\n\nUF da seccional: ${uf}`,
            },
          ],
        },
      ],
    })

    const bloco = response.content.find((c) => c.type === 'text')
    const raw = bloco && bloco.type === 'text' ? bloco.text : ''
    const parsed = extrairJson(raw)
    if (!parsed) {
      return NextResponse.json(
        { error: 'Não consegui extrair itens do PDF. Tente outro arquivo ou informe manualmente.' },
        { status: 422 },
      )
    }

    const itens = parseItensJson(parsed.itens)
    const now = new Date().toISOString()
    const ano = Number(parsed.ano) || new Date().getFullYear()
    const nome =
      parsed.nome != null
        ? String(parsed.nome)
        : `Tabela de Honorários OAB/${uf} (PDF)`

    const row = {
      uf,
      ano,
      nome,
      itens,
      fonte_url: null as string | null,
      consultado_em: now,
      verificado_por: user.id,
      atualizado_em: now,
      meta: { origem: 'pdf_usuario', arquivo: file.name, user_id: user.id },
    }

    try {
      const { data, error } = await supabaseAdmin
        .from('oab_tabelas')
        .upsert(row, { onConflict: 'uf' })
        .select('*')
        .single()
      if (!error && data) {
        return NextResponse.json({
          tabela: rowParaOabTabela(data as Record<string, unknown>),
          fonte: 'pdf',
        })
      }
    } catch {
      /* soft */
    }

    return NextResponse.json({
      tabela: {
        id: '',
        uf,
        ano,
        nome,
        itens,
        fonte_url: null,
        consultado_em: now,
        verificado_por: user.id,
      },
      fonte: 'pdf_sem_persistir',
    })
  } catch (e) {
    console.warn('[oab-tabelas/extrair-pdf]', e)
    return NextResponse.json(
      { error: 'Falha ao analisar o PDF. Tente novamente ou informe os valores manualmente.' },
      { status: 500 },
    )
  }
}
