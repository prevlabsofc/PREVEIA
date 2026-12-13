import type {
  CartilhaLinkPublico,
  ConteudoInstitucional,
  OrigemConteudoInstitucional,
  SecaoInstitucional,
  TipoConteudoInstitucional,
  VisibilidadeConteudoInstitucional,
} from '@/lib/institucional/tipos'

function str(v: unknown, fallback = ''): string {
  if (v == null) return fallback
  return String(v)
}

function strOrNull(v: unknown): string | null {
  if (v == null || v === '') return null
  return String(v)
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function bool(v: unknown, fallback = true): boolean {
  if (typeof v === 'boolean') return v
  return fallback
}

const TIPOS: TipoConteudoInstitucional[] = [
  'orientacao',
  'cartilha',
  'secao_item',
]
const ORIGENS: OrigemConteudoInstitucional[] = [
  'marple',
  'escritorio',
  'pessoal',
]
const VIS: VisibilidadeConteudoInstitucional[] = [
  'publico',
  'escritorio',
  'privado',
]

export function rowConteudoInstitucional(
  row: Record<string, unknown>,
): ConteudoInstitucional {
  const tipoRaw = str(row.tipo, 'orientacao')
  const origemRaw = str(row.origem, 'marple')
  const visRaw = str(row.visibilidade, 'escritorio')
  return {
    id: str(row.id),
    tipo: (TIPOS.includes(tipoRaw as TipoConteudoInstitucional)
      ? tipoRaw
      : 'orientacao') as TipoConteudoInstitucional,
    secao_id: strOrNull(row.secao_id),
    titulo: str(row.titulo),
    corpo: str(row.corpo, 'Conteúdo em preparação'),
    arquivo_path: strOrNull(row.arquivo_path),
    origem: (ORIGENS.includes(origemRaw as OrigemConteudoInstitucional)
      ? origemRaw
      : 'marple') as OrigemConteudoInstitucional,
    office_id: strOrNull(row.office_id),
    owner_id: strOrNull(row.owner_id),
    visibilidade: (VIS.includes(visRaw as VisibilidadeConteudoInstitucional)
      ? visRaw
      : 'escritorio') as VisibilidadeConteudoInstitucional,
    ativo: bool(row.ativo, true),
    ordem: num(row.ordem, 0),
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
  }
}

export function rowSecaoInstitucional(
  row: Record<string, unknown>,
): SecaoInstitucional {
  return {
    id: str(row.id),
    office_id: str(row.office_id),
    nome: str(row.nome),
    icone: str(row.icone, 'folder'),
    ordem: num(row.ordem, 0),
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
  }
}

export function rowCartilhaLink(
  row: Record<string, unknown>,
): CartilhaLinkPublico {
  return {
    id: str(row.id),
    token: str(row.token),
    conteudo_id: str(row.conteudo_id),
    expira_em: str(row.expira_em),
    created_by: strOrNull(row.created_by),
    created_at: str(row.created_at),
  }
}
