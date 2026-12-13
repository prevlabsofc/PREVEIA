import type {
  FonteMonitorada,
  MonitorItem,
  ValorOficial,
  NivelMonitor,
  StatusMonitorItem,
  StatusValorOficial,
  FonteTipo,
  FonteCategoria,
  FonteFrequencia,
} from './tipos'

function asRecord(v: unknown): Record<string, unknown> {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    return v as Record<string, unknown>
  }
  return {}
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  return v.map((x) => String(x)).filter(Boolean)
}

export function rowFonte(row: Record<string, unknown>): FonteMonitorada {
  return {
    id: String(row.id),
    nome: String(row.nome || ''),
    tipo: (row.tipo as FonteTipo) || 'pagina',
    url: String(row.url || ''),
    categoria: (row.categoria as FonteCategoria) || 'norma',
    frequencia: (row.frequencia as FonteFrequencia) || 'diaria',
    ativo: Boolean(row.ativo),
    ultimo_hash: row.ultimo_hash != null ? String(row.ultimo_hash) : null,
    ultima_checagem:
      row.ultima_checagem != null ? String(row.ultima_checagem) : null,
    ultimo_erro: row.ultimo_erro != null ? String(row.ultimo_erro) : null,
    erros_seguidos: Number(row.erros_seguidos || 0),
    meta: asRecord(row.meta),
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
  }
}

export function rowMonitorItem(row: Record<string, unknown>): MonitorItem {
  return {
    id: String(row.id),
    fonte_id: row.fonte_id != null ? String(row.fonte_id) : null,
    categoria: (row.categoria as FonteCategoria) || 'norma',
    nivel: (row.nivel as NivelMonitor) || 'informativo',
    titulo: String(row.titulo || ''),
    resumo: row.resumo != null ? String(row.resumo) : null,
    o_que_mudou: row.o_que_mudou != null ? String(row.o_que_mudou) : null,
    vigencia_inicio:
      row.vigencia_inicio != null ? String(row.vigencia_inicio) : null,
    normas_afetadas: asStringArray(row.normas_afetadas),
    fonte_url: String(row.fonte_url || ''),
    trecho: String(row.trecho || ''),
    status: (row.status as StatusMonitorItem) || 'pendente',
    valor_chave: row.valor_chave != null ? String(row.valor_chave) : null,
    valor_numero:
      row.valor_numero != null && Number.isFinite(Number(row.valor_numero))
        ? Number(row.valor_numero)
        : null,
    base_juridica_item_id:
      row.base_juridica_item_id != null
        ? String(row.base_juridica_item_id)
        : null,
    valores_oficiais_id:
      row.valores_oficiais_id != null
        ? String(row.valores_oficiais_id)
        : null,
    aprovado_por: row.aprovado_por != null ? String(row.aprovado_por) : null,
    aprovado_em: row.aprovado_em != null ? String(row.aprovado_em) : null,
    comentario: row.comentario != null ? String(row.comentario) : null,
    rejeitado_por:
      row.rejeitado_por != null ? String(row.rejeitado_por) : null,
    rejeitado_em:
      row.rejeitado_em != null ? String(row.rejeitado_em) : null,
    meta: asRecord(row.meta),
    lembrete_3d_em:
      row.lembrete_3d_em != null ? String(row.lembrete_3d_em) : null,
    lembrete_7d_em:
      row.lembrete_7d_em != null ? String(row.lembrete_7d_em) : null,
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
  }
}

export function rowValorOficial(row: Record<string, unknown>): ValorOficial {
  const ant = row.versao_anterior
  return {
    id: String(row.id),
    chave: String(row.chave || ''),
    valor: Number(row.valor),
    vigencia_inicio: String(row.vigencia_inicio || ''),
    fonte_url: String(row.fonte_url || ''),
    trecho: String(row.trecho || ''),
    status: (row.status as StatusValorOficial) || 'vigente',
    aplicado_em: row.aplicado_em != null ? String(row.aplicado_em) : null,
    aplicado_por: String(row.aplicado_por || ''),
    versao_anterior:
      ant && typeof ant === 'object' && !Array.isArray(ant)
        ? (ant as Record<string, unknown>)
        : null,
    monitor_item_id:
      row.monitor_item_id != null ? String(row.monitor_item_id) : null,
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
  }
}
