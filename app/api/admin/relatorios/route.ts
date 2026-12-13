import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import {
  montarRelatorio,
  relatorioParaCsv,
  relatorioParaHtml,
  resolverPeriodo,
  type PeriodoPreset,
} from '@/lib/relatorios'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  const url = new URL(req.url)
  const preset = (url.searchParams.get('periodo') || '30d') as PeriodoPreset
  const officeId = url.searchParams.get('office_id')
  const inicio = url.searchParams.get('inicio')
  const fim = url.searchParams.get('fim')
  const formato = url.searchParams.get('formato') // csv | html | json

  const filtro = resolverPeriodo(
    ['7d', '30d', '90d', 'custom'].includes(preset) ? preset : '30d',
    inicio,
    fim,
  )
  if (officeId) filtro.officeId = officeId

  const sb = createAdminClient()
  const relatorio = await montarRelatorio(sb, filtro)

  if (formato === 'csv') {
    const csv = relatorioParaCsv(relatorio)
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="relatorios-marple.csv"',
      },
    })
  }

  if (formato === 'html' || formato === 'pdf') {
    const html = relatorioParaHtml(relatorio)
    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
      },
    })
  }

  return NextResponse.json({ ok: true, relatorio })
}
