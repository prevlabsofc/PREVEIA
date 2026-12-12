import { NextResponse } from 'next/server'
import { cnpjSomenteDigitos, type BrasilApiCnpj } from '@/lib/escritorio'
import { validarCnpj } from '@/lib/pagamentos/validacao'

export type CnpjLookupResult = {
  razao_social: string
  nome_fantasia: string
  cep: string
  logradouro: string
  numero: string
  complemento: string
  bairro: string
  municipio: string
  uf: string
  telefone: string
  email: string
  fonte: 'brasilapi' | 'receitaws'
}

function limpar(v: unknown): string {
  return String(v ?? '').trim()
}

function fromBrasilApi(data: BrasilApiCnpj): CnpjLookupResult {
  return {
    razao_social: limpar(data.razao_social),
    nome_fantasia: limpar(data.nome_fantasia),
    cep: limpar(data.cep).replace(/\D/g, ''),
    logradouro: limpar(data.logradouro),
    numero: limpar(data.numero),
    complemento: limpar(data.complemento),
    bairro: limpar(data.bairro),
    municipio: limpar(data.municipio),
    uf: limpar(data.uf).toUpperCase(),
    telefone: limpar(data.ddd_telefone_1),
    email: limpar(data.email),
    fonte: 'brasilapi',
  }
}

function fromReceitaWs(data: Record<string, unknown>): CnpjLookupResult | null {
  if (String(data.status || '').toUpperCase() === 'ERROR') return null
  return {
    razao_social: limpar(data.nome),
    nome_fantasia: limpar(data.fantasia),
    cep: limpar(data.cep).replace(/\D/g, ''),
    logradouro: limpar(data.logradouro),
    numero: limpar(data.numero),
    complemento: limpar(data.complemento),
    bairro: limpar(data.bairro),
    municipio: limpar(data.municipio),
    uf: limpar(data.uf).toUpperCase(),
    telefone: limpar(data.telefone),
    email: limpar(data.email),
    fonte: 'receitaws',
  }
}

async function buscarBrasilApi(digits: string): Promise<CnpjLookupResult | null> {
  try {
    const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${digits}`, {
      next: { revalidate: 0 },
    })
    if (!res.ok) return null
    const data = (await res.json()) as BrasilApiCnpj
    return fromBrasilApi(data)
  } catch {
    return null
  }
}

async function buscarReceitaWs(digits: string): Promise<CnpjLookupResult | null> {
  try {
    const res = await fetch(`https://www.receitaws.com.br/v1/cnpj/${digits}`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 0 },
    })
    if (!res.ok) return null
    const data = (await res.json()) as Record<string, unknown>
    return fromReceitaWs(data)
  } catch {
    return null
  }
}

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ cnpj: string }> },
) {
  const { cnpj } = await ctx.params
  const digits = cnpjSomenteDigitos(cnpj)
  if (digits.length !== 14) {
    return NextResponse.json({ error: 'cnpj_incompleto' }, { status: 400 })
  }
  if (!validarCnpj(digits)) {
    return NextResponse.json({ error: 'cnpj_invalido' }, { status: 400 })
  }

  const brasil = await buscarBrasilApi(digits)
  if (brasil) return NextResponse.json(brasil)

  const receita = await buscarReceitaWs(digits)
  if (receita) return NextResponse.json(receita)

  return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
}
