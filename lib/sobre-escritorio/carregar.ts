/**
 * Carrega dados do card "Sobre" com timeout de 8s.
 * Contatos reutilizam colunas existentes (Tarefa B / institucional).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { logoEscritorioUsuario } from '@/lib/escritorio'
import { formatarEnderecoSobre } from '@/lib/sobre-escritorio/formatar-endereco'
import type { SobreCardDados, SobreLoadResult } from '@/lib/sobre-escritorio/types'

export const SOBRE_LOAD_TIMEOUT_MS = 8_000

const OFFICE_SOBRE_SELECT = [
  'id',
  'nome',
  'logo_url',
  'telefone',
  'email_comercial',
  'logradouro',
  'numero',
  'complemento',
  'bairro',
  'cidade',
  'uf',
  'cep',
  'sobre_slogan',
  'sobre_texto',
  'sobre_areas',
  'sobre_exibir',
].join(', ')

/** Só colunas reais + sobre_* (endereco_* detalhado ainda pode faltar em algumas bases). */
const LAWYER_SOBRE_SELECT = [
  'id',
  'name',
  'logo_url',
  'phone',
  'whatsapp',
  'email',
  'endereco',
  'cidade',
  'estado',
  'cep',
  'sobre_slogan',
  'sobre_texto',
  'sobre_areas',
  'sobre_exibir',
].join(', ')

type OfficeSobreRow = {
  id: string
  nome: string | null
  logo_url: string | null
  telefone: string | null
  email_comercial: string | null
  logradouro: string | null
  numero: string | null
  complemento: string | null
  bairro: string | null
  cidade: string | null
  uf: string | null
  cep: string | null
  sobre_slogan: string | null
  sobre_texto: string | null
  sobre_areas: string[] | null
  sobre_exibir: boolean | null
}

type LawyerSobreRow = {
  id: string
  name: string | null
  logo_url: string | null
  phone: string | null
  whatsapp: string | null
  email: string | null
  endereco: string | null
  cidade: string | null
  estado: string | null
  cep: string | null
  sobre_slogan: string | null
  sobre_texto: string | null
  sobre_areas: string[] | null
  sobre_exibir: boolean | null
}

function textoPreenchido(v: string | null | undefined): boolean {
  return Boolean(String(v || '').trim())
}

function areasNorm(v: string[] | null | undefined): string[] {
  if (!Array.isArray(v)) return []
  return v.map((a) => String(a || '').trim()).filter(Boolean).slice(0, 8)
}

function officeParaCard(row: OfficeSobreRow): SobreCardDados {
  return {
    fonte: 'office',
    nome: String(row.nome || 'Escritório').trim() || 'Escritório',
    logoUrl: logoEscritorioUsuario(row.logo_url) || null,
    slogan: textoPreenchido(row.sobre_slogan) ? String(row.sobre_slogan).trim() : null,
    texto: String(row.sobre_texto || '').trim(),
    areas: areasNorm(row.sobre_areas),
    telefone: textoPreenchido(row.telefone) ? String(row.telefone).trim() : null,
    email: textoPreenchido(row.email_comercial)
      ? String(row.email_comercial).trim()
      : null,
    endereco: formatarEnderecoSobre({
      logradouro: row.logradouro,
      numero: row.numero,
      complemento: row.complemento,
      bairro: row.bairro,
      cidade: row.cidade,
      uf: row.uf,
      cep: row.cep,
    }),
    exibir: row.sobre_exibir !== false,
  }
}

function lawyerParaCard(row: LawyerSobreRow): SobreCardDados {
  return {
    fonte: 'lawyer',
    nome: String(row.name || 'Advogado').trim() || 'Advogado',
    logoUrl: logoEscritorioUsuario(row.logo_url) || null,
    slogan: textoPreenchido(row.sobre_slogan) ? String(row.sobre_slogan).trim() : null,
    texto: String(row.sobre_texto || '').trim(),
    areas: areasNorm(row.sobre_areas),
    telefone: textoPreenchido(row.whatsapp || row.phone)
      ? String(row.whatsapp || row.phone).trim()
      : null,
    email: textoPreenchido(row.email) ? String(row.email).trim() : null,
    endereco: formatarEnderecoSobre({
      cidade: row.cidade,
      uf: row.estado,
      cep: row.cep,
      endereco: row.endereco,
    }),
    exibir: row.sobre_exibir !== false,
  }
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      p,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), ms)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/**
 * Decide se mostra card do escritório/autônomo ou cai no Sobre o Marple.
 * Soft-fail se colunas ainda não existirem (migration pendente).
 */
export async function carregarSobreParaLogo(
  // TODO-INTEGRACAO: tipar com Database quando migration estiver em todas as bases
  supabase: SupabaseClient,
  opts: {
    lawyerId: string
    officeId: string | null
    atuoSemSociedade?: boolean | null
    timeoutMs?: number
  },
): Promise<SobreLoadResult> {
  const timeoutMs = opts.timeoutMs ?? SOBRE_LOAD_TIMEOUT_MS

  try {
    const result = await withTimeout(
      (async (): Promise<SobreLoadResult> => {
        const autonomo = opts.atuoSemSociedade === true

        if (autonomo) {
          const { data, error } = await supabase
            .from('lawyers')
            .select(LAWYER_SOBRE_SELECT)
            .eq('id', opts.lawyerId)
            .maybeSingle()

          if (error) {
            // Colunas pendentes → Marple
            if (/column|42703|does not exist/i.test(error.message || '')) {
              return { kind: 'marple' }
            }
            return { kind: 'error', message: error.message }
          }
          if (!data) return { kind: 'marple' }
          const row = data as unknown as LawyerSobreRow
          const card = lawyerParaCard(row)
          if (!card.exibir || !textoPreenchido(card.texto)) {
            return { kind: 'marple' }
          }
          return { kind: 'card', dados: card }
        }

        if (!opts.officeId) return { kind: 'marple' }

        const { data, error } = await supabase
          .from('offices')
          .select(OFFICE_SOBRE_SELECT)
          .eq('id', opts.officeId)
          .maybeSingle()

        if (error) {
          if (/column|42703|does not exist/i.test(error.message || '')) {
            return { kind: 'marple' }
          }
          return { kind: 'error', message: error.message }
        }
        if (!data) return { kind: 'marple' }
        const row = data as unknown as OfficeSobreRow
        const card = officeParaCard(row)
        if (!card.exibir || !textoPreenchido(card.texto)) {
          return { kind: 'marple' }
        }
        return { kind: 'card', dados: card }
      })(),
      timeoutMs,
    )
    return result
  } catch {
    // timeout ou falha → Sobre o Marple (sem spinner infinito)
    return { kind: 'marple' }
  }
}

export function cardDeFormPreview(input: {
  fonte: 'office' | 'lawyer'
  nome: string
  logoUrl?: string | null
  slogan?: string | null
  texto?: string | null
  areas?: string[]
  telefone?: string | null
  email?: string | null
  endereco?: string | null
  exibir?: boolean
}): SobreCardDados {
  return {
    fonte: input.fonte,
    nome: String(input.nome || '').trim() || (input.fonte === 'lawyer' ? 'Advogado' : 'Escritório'),
    logoUrl: logoEscritorioUsuario(input.logoUrl) || null,
    slogan: textoPreenchido(input.slogan) ? String(input.slogan).trim() : null,
    texto: String(input.texto || '').trim(),
    areas: areasNorm(input.areas),
    telefone: textoPreenchido(input.telefone) ? String(input.telefone).trim() : null,
    email: textoPreenchido(input.email) ? String(input.email).trim() : null,
    endereco: textoPreenchido(input.endereco) ? String(input.endereco).trim() : null,
    exibir: input.exibir !== false,
  }
}
