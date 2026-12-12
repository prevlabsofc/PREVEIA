import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import Anthropic from '@anthropic-ai/sdk'
import {
  cacheOabExpirada,
  fonteOficialUf,
  mensagemFalhaConsultaOab,
  parseItensJson,
  rowParaOabTabela,
  UFS_BRASIL,
  type OabTabelaItem,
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

const PROMPT_EXTRACAO = `Você analisa texto/HTML do site oficial de uma seccional da OAB (tabela de honorários).

Extraia APENAS itens relacionados a Direito Previdenciário (judicial e/ou administrativo): benefícios, aposentadoria, auxílio, BPC/LOAS, revisão, averbação, etc.

Responda APENAS JSON válido (sem markdown):
{
  "ano": 2024,
  "nome": "nome oficial da tabela se constar",
  "itens": [
    {
      "nome": "descrição do item",
      "ambito": "judicial|administrativo|ambos",
      "valor_minimo": null,
      "percentual_minimo": 20,
      "codigo": null,
      "observacao": null
    }
  ],
  "fonte_url_detectada": null
}

Regras:
- Português brasileiro.
- Se não houver itens previdenciários claros, retorne itens: [].
- percentual_minimo e valor_minimo só quando explícitos no texto.
- Não invente valores.`

function extrairJson(texto: string): Record<string, unknown> | null {
  const limpo = texto.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')
  try {
    return JSON.parse(limpo) as Record<string, unknown>
  } catch {
    /* fallthrough */
  }
  const m = limpo.match(/\{[\s\S]*\}/)
  if (!m) return null
  try {
    return JSON.parse(m[0]) as Record<string, unknown>
  } catch {
    return null
  }
}

async function baixarTextoSite(url: string): Promise<{ texto: string; ok: boolean }> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; MarpleBot/1.0; +https://marple.app; honorarios-oab)',
        Accept: 'text/html,application/xhtml+xml,application/pdf,text/plain',
      },
      signal: AbortSignal.timeout(25000),
    })
    if (!res.ok) return { texto: '', ok: false }
    const ct = res.headers.get('content-type') || ''
    if (ct.includes('application/pdf')) {
      // PDF bruto — devolve marcador; extração rica fica no endpoint PDF.
      return { texto: `[PDF binário em ${url}]`, ok: false }
    }
    let html = await res.text()
    // Remove scripts/styles e comprime
    html = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (html.length > 80000) html = html.slice(0, 80000)
    return { texto: html, ok: html.length > 200 }
  } catch {
    return { texto: '', ok: false }
  }
}

/**
 * POST { uf, forcar?: boolean }
 * Usa cache se < 30 dias; senão busca site oficial + IA.
 */
export async function POST(req: NextRequest) {
  const supabase = await supabaseFromCookies()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let body: { uf?: string; forcar?: boolean; valores_manuais?: OabTabelaItem[] }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const uf = String(body.uf || '')
    .toUpperCase()
    .trim()
  if (!UFS_BRASIL.includes(uf as (typeof UFS_BRASIL)[number])) {
    return NextResponse.json({ error: 'UF inválida' }, { status: 400 })
  }

  // 1) Cache
  try {
    const { data: cached } = await supabase
      .from('oab_tabelas')
      .select('*')
      .eq('uf', uf)
      .maybeSingle()

    if (
      cached &&
      !body.forcar &&
      !cacheOabExpirada(String(cached.consultado_em))
    ) {
      return NextResponse.json({
        tabela: rowParaOabTabela(cached as Record<string, unknown>),
        fonte: 'cache',
      })
    }
  } catch {
    // migration ausente — segue para consulta
  }

  const fonte = fonteOficialUf(uf)
  const { texto, ok } = await baixarTextoSite(fonte)

  if (!ok || !process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({
      tabela: null,
      fonte: 'falha',
      aviso: mensagemFalhaConsultaOab(uf),
      fonte_url: fonte,
      pode_informar_manual: true,
      pode_anexar_pdf: true,
    })
  }

  try {
    const response = await anthropic.messages.create({
      model: MODELO_RAPIDO,
      max_tokens: 2500,
      messages: [
        {
          role: 'user',
          content: `${PROMPT_EXTRACAO}\n\nUF: ${uf}\nURL: ${fonte}\n\nTEXTO DO SITE:\n${texto}`,
        },
      ],
    })
    const bloco = response.content.find((c) => c.type === 'text')
    const raw = bloco && bloco.type === 'text' ? bloco.text : ''
    const parsed = extrairJson(raw)
    if (!parsed) {
      return NextResponse.json({
        tabela: null,
        fonte: 'falha',
        aviso: mensagemFalhaConsultaOab(uf),
        fonte_url: fonte,
        pode_informar_manual: true,
        pode_anexar_pdf: true,
      })
    }

    const itens = parseItensJson(parsed.itens)
    const now = new Date().toISOString()
    const ano =
      Number(parsed.ano) || new Date().getFullYear()
    const nome =
      parsed.nome != null
        ? String(parsed.nome)
        : `Tabela de Honorários OAB/${uf}`
    const fonteUrl =
      parsed.fonte_url_detectada != null
        ? String(parsed.fonte_url_detectada)
        : fonte

    const row = {
      uf,
      ano,
      nome,
      itens,
      fonte_url: fonteUrl,
      consultado_em: now,
      verificado_por: null as string | null,
      atualizado_em: now,
      meta: { origem: 'consulta_ia', user_id: user.id },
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
          fonte: 'consulta',
        })
      }
    } catch {
      // soft-fail se migration ausente — devolve sem persistir
    }

    return NextResponse.json({
      tabela: {
        id: '',
        uf,
        ano,
        nome,
        itens,
        fonte_url: fonteUrl,
        consultado_em: now,
        verificado_por: null,
      },
      fonte: 'consulta_sem_persistir',
      aviso:
        'Consulta ok, mas a tabela oab_tabelas ainda não está no banco (aplique a migration).',
    })
  } catch (e) {
    console.warn('[oab-tabelas/consultar]', e)
    return NextResponse.json({
      tabela: null,
      fonte: 'falha',
      aviso: mensagemFalhaConsultaOab(uf),
      fonte_url: fonte,
      pode_informar_manual: true,
      pode_anexar_pdf: true,
    })
  }
}
