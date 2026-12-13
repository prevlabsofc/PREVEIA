import type {
  AcessoConteudo,
  AulaProgresso,
  CursoAula,
  CursoMaterial,
  CursoModulo,
  ModeloPronto,
  RecursoConteudoTipo,
} from '@/lib/conteudo/tipos'
import { normalizarVisibilidade } from '@/lib/conteudo/visibilidade'

function str(v: unknown, fallback = ''): string {
  if (v == null) return fallback
  return String(v)
}

function strOrNull(v: unknown): string | null {
  if (v == null || v === '') return null
  return String(v)
}

function bool(v: unknown, fallback = false): boolean {
  return v === true ? true : v === false ? false : fallback
}

function num(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : fallback
}

function planosArr(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  return v.map((p) => String(p || '').trim().toLowerCase()).filter(Boolean)
}

export function rowModeloPronto(row: Record<string, unknown>): ModeloPronto {
  const vis = normalizarVisibilidade({
    vis_publico: bool(row.vis_publico),
    vis_liberado: bool(row.vis_liberado),
    vis_pessoas: bool(row.vis_pessoas),
    planos_liberados: planosArr(row.planos_liberados),
  })
  const familiaRaw = strOrNull(row.familia)
  const familia =
    familiaRaw === 'custodio' ||
    familiaRaw === 'generico' ||
    familiaRaw === 'proprio'
      ? familiaRaw
      : null
  const modo =
    str(row.modo_preenchimento, 'campos') === 'so_imprimir'
      ? 'so_imprimir'
      : 'campos'

  return {
    id: str(row.id),
    titulo: str(row.titulo),
    categoria: str(row.categoria, 'geral'),
    beneficio: str(row.beneficio),
    descricao: str(row.descricao),
    revisado_em: strOrNull(row.revisado_em),
    arquivo_path: strOrNull(row.arquivo_path),
    arquivo_nome: strOrNull(row.arquivo_nome),
    arquivo_bytes: row.arquivo_bytes == null ? null : num(row.arquivo_bytes),
    slug: strOrNull(row.slug),
    familia,
    chave_modelo: strOrNull(row.chave_modelo),
    arquivo_imprimir_path: strOrNull(row.arquivo_imprimir_path),
    arquivo_imprimir_nome: strOrNull(row.arquivo_imprimir_nome),
    arquivo_imprimir_bytes:
      row.arquivo_imprimir_bytes == null ? null : num(row.arquivo_imprimir_bytes),
    arquivo_template_path: strOrNull(row.arquivo_template_path),
    arquivo_template_nome: strOrNull(row.arquivo_template_nome),
    arquivo_template_bytes:
      row.arquivo_template_bytes == null ? null : num(row.arquivo_template_bytes),
    office_id: strOrNull(row.office_id),
    modo_preenchimento: modo,
    publicado: bool(row.publicado),
    ordem: num(row.ordem),
    created_by: strOrNull(row.created_by),
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
    ...vis,
  }
}

export function rowCursoModulo(row: Record<string, unknown>): CursoModulo {
  const vis = normalizarVisibilidade({
    vis_publico: bool(row.vis_publico),
    vis_liberado: bool(row.vis_liberado),
    vis_pessoas: bool(row.vis_pessoas),
    planos_liberados: planosArr(row.planos_liberados),
  })
  return {
    id: str(row.id),
    titulo: str(row.titulo),
    descricao: str(row.descricao),
    ordem: num(row.ordem),
    publicado: bool(row.publicado),
    created_by: strOrNull(row.created_by),
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
    ...vis,
  }
}

export function rowCursoAula(row: Record<string, unknown>): CursoAula {
  const vis = normalizarVisibilidade({
    vis_publico: bool(row.vis_publico),
    vis_liberado: bool(row.vis_liberado),
    vis_pessoas: bool(row.vis_pessoas),
    planos_liberados: planosArr(row.planos_liberados),
  })
  return {
    id: str(row.id),
    modulo_id: str(row.modulo_id),
    titulo: str(row.titulo),
    descricao: str(row.descricao),
    ordem: num(row.ordem),
    publicado: bool(row.publicado),
    video_url: strOrNull(row.video_url),
    video_path: strOrNull(row.video_path),
    herdar_visibilidade: bool(row.herdar_visibilidade, true),
    created_by: strOrNull(row.created_by),
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
    ...vis,
  }
}

export function rowCursoMaterial(row: Record<string, unknown>): CursoMaterial {
  const tipoRaw = str(row.tipo, 'outro')
  const tipo: CursoMaterial['tipo'] =
    tipoRaw === 'imagem' || tipoRaw === 'pdf' ? tipoRaw : 'outro'
  return {
    id: str(row.id),
    aula_id: str(row.aula_id),
    tipo,
    titulo: str(row.titulo),
    arquivo_path: str(row.arquivo_path),
    arquivo_nome: strOrNull(row.arquivo_nome),
    ordem: num(row.ordem),
    created_at: str(row.created_at),
  }
}

export function rowAcesso(row: Record<string, unknown>): AcessoConteudo {
  const tipoRaw = str(row.recurso_tipo)
  const recurso_tipo: RecursoConteudoTipo =
    tipoRaw === 'modulo' || tipoRaw === 'aula' || tipoRaw === 'modelo'
      ? tipoRaw
      : 'modelo'
  return {
    id: str(row.id),
    recurso_tipo,
    recurso_id: str(row.recurso_id),
    lawyer_id: strOrNull(row.lawyer_id),
    office_id: strOrNull(row.office_id),
    created_at: str(row.created_at),
  }
}

export function rowProgresso(row: Record<string, unknown>): AulaProgresso {
  return {
    id: str(row.id),
    aula_id: str(row.aula_id),
    lawyer_id: str(row.lawyer_id),
    concluido_em: str(row.concluido_em),
  }
}
