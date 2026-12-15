'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Shield, Eye, Save, Download, Package, Trash2 } from 'lucide-react'
import { showToast } from '@/lib/ui/toast'
import { RETENCAO_MESES_PADRAO } from '@/lib/lgpd/constantes'
import {
  DIAS_RETENCAO_POS_CANCELAMENTO,
  EXPORT_LINK_DIAS,
} from '@/lib/exportacao/constantes'

type Props = { isLight: boolean }

type AcessoItem = {
  id: string
  titulo: string | null
  categoria: string
  acao?: string | null
  created_at: string
  lawyer_nome: string | null
  client_id: string | null
}

type ExportItem = {
  id: string
  status: string
  escopo: string
  created_at: string
  link_expira_em: string | null
  erro_mensagem: string | null
  itens_resumo?: Record<string, unknown> | null
}

export function PrivacidadeDadosTab({ isLight }: Props) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [isOwner, setIsOwner] = useState(false)
  const [meses, setMeses] = useState(RETENCAO_MESES_PADRAO)
  const [migrationPendente, setMigrationPendente] = useState(false)
  const [migrationExport, setMigrationExport] = useState(false)
  const [acessos, setAcessos] = useState<AcessoItem[]>([])
  const [carregandoAcessos, setCarregandoAcessos] = useState(false)
  const [exports, setExports] = useState<ExportItem[]>([])
  const [exportando, setExportando] = useState(false)
  const [baixandoId, setBaixandoId] = useState<string | null>(null)
  const [limpandoExemplos, setLimpandoExemplos] = useState(false)

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#888'
  const cardBg = isLight ? '#fff' : 'rgba(255,255,255,0.03)'
  const border = '1px solid rgba(212,175,55,0.25)'

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/lgpd/retencao')
      const json = (await res.json().catch(() => ({}))) as {
        isOwner?: boolean
        meses?: number
        migrationPendente?: boolean
      }
      setIsOwner(Boolean(json.isOwner))
      setMeses(
        typeof json.meses === 'number' ? json.meses : RETENCAO_MESES_PADRAO,
      )
      setMigrationPendente(Boolean(json.migrationPendente))
    } catch {
      showToast('Não foi possível carregar a retenção.', 'erro')
    } finally {
      setLoading(false)
    }
  }, [])

  const carregarAcessos = useCallback(async () => {
    setCarregandoAcessos(true)
    try {
      const res = await fetch('/api/lgpd/acessos?limit=40')
      const json = (await res.json().catch(() => ({}))) as {
        itens?: AcessoItem[]
        migrationPendente?: boolean
      }
      setAcessos(Array.isArray(json.itens) ? json.itens : [])
      if (json.migrationPendente) setMigrationPendente(true)
    } catch {
      // silencioso
    } finally {
      setCarregandoAcessos(false)
    }
  }, [])

  const carregarExports = useCallback(async () => {
    try {
      const res = await fetch('/api/exportar/tudo')
      const json = (await res.json().catch(() => ({}))) as {
        itens?: ExportItem[]
        migrationPendente?: boolean
      }
      setExports(Array.isArray(json.itens) ? json.itens : [])
      if (json.migrationPendente) setMigrationExport(true)
    } catch {
      // silencioso
    }
  }, [])

  useEffect(() => {
    void carregar()
    void carregarExports()
  }, [carregar, carregarExports])

  useEffect(() => {
    if (isOwner) void carregarAcessos()
  }, [isOwner, carregarAcessos])

  useEffect(() => {
    const emAndamento = exports.some(
      (e) => e.status === 'pendente' || e.status === 'processando',
    )
    if (!emAndamento) return
    const t = window.setInterval(() => void carregarExports(), 8000)
    return () => window.clearInterval(t)
  }, [exports, carregarExports])

  async function salvarRetencao() {
    setSaving(true)
    try {
      const res = await fetch('/api/lgpd/retencao', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meses }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        migrationPendente?: boolean
      }
      if (!res.ok || !json.ok) {
        if (json.migrationPendente) {
          setMigrationPendente(true)
          showToast('Aplique a migration LGPD no Supabase.', 'erro')
        } else {
          showToast(json.error || 'Falha ao salvar', 'erro')
        }
        return
      }
      showToast('Retenção salva', 'ok')
    } catch {
      showToast('Falha de rede ao salvar', 'erro')
    } finally {
      setSaving(false)
    }
  }

  async function solicitarExport() {
    setExportando(true)
    try {
      const res = await fetch('/api/exportar/tudo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        migrationPendente?: boolean
      }
      if (!res.ok || !json.ok) {
        if (json.migrationPendente) {
          setMigrationExport(true)
          showToast(
            'Aplique a migration 20261223_V_exportacao no Supabase.',
            'erro',
          )
        } else {
          showToast(json.error || 'Falha ao solicitar exportação', 'erro')
        }
        return
      }
      showToast(
        'Exportação iniciada. Você receberá notificação e e-mail quando o zip estiver pronto.',
        'ok',
      )
      void carregarExports()
    } catch {
      showToast('Falha de rede ao exportar', 'erro')
    } finally {
      setExportando(false)
    }
  }

  async function baixarExport(id: string) {
    setBaixandoId(id)
    try {
      const res = await fetch(`/api/exportar/tudo?id=${id}&download=1`)
      const json = (await res.json().catch(() => ({}))) as {
        url?: string
        error?: string
        expirado?: boolean
      }
      if (!res.ok || !json.url) {
        showToast(
          json.expirado
            ? 'Link expirado. Solicite uma nova exportação.'
            : json.error || 'Download indisponível',
          'erro',
        )
        void carregarExports()
        return
      }
      window.open(json.url, '_blank', 'noopener,noreferrer')
    } catch {
      showToast('Falha ao obter o link', 'erro')
    } finally {
      setBaixandoId(null)
    }
  }

  async function limparExemplos() {
    const ok = window.confirm(
      'Remover todos os dados de exemplo (Maria Exemplo e petições [Exemplo]) deste escritório? Esta ação não pode ser desfeita.',
    )
    if (!ok) return
    setLimpandoExemplos(true)
    try {
      const res = await fetch('/api/feedback/cliente-exemplo', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ todos: true }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        clientes?: number
        documentos?: number
      }
      if (!res.ok || !json.ok) {
        showToast(json.error || 'Não foi possível limpar os exemplos.', 'erro')
        return
      }
      const c = json.clientes ?? 0
      const d = json.documentos ?? 0
      showToast(
        c + d === 0
          ? 'Nenhum dado de exemplo encontrado.'
          : `Exemplos removidos: ${c} cliente(s), ${d} documento(s).`,
        'ok',
      )
    } catch {
      showToast('Falha de rede ao limpar exemplos.', 'erro')
    } finally {
      setLimpandoExemplos(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-10" style={{ color: muted }}>
        <Loader2 size={18} className="animate-spin" /> Carregando…
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {migrationPendente && (
        <div
          className="rounded-xl px-4 py-3 text-sm"
          style={{
            background: 'rgba(212,175,55,0.08)',
            border,
            color: muted,
          }}
        >
          Migration <code>20261222_U_lgpd</code> ainda não aplicada no Supabase.
          Cole o arquivo <code>_COPIAR_NO_SUPABASE_20261222_U_lgpd.sql</code> no
          SQL Editor.
        </div>
      )}

      {migrationExport && (
        <div
          className="rounded-xl px-4 py-3 text-sm"
          style={{
            background: 'rgba(212,175,55,0.08)',
            border,
            color: muted,
          }}
        >
          Migration <code>20261223_V_exportacao</code> ainda não aplicada.
          Cole <code>_COPIAR_NO_SUPABASE_20261223_V_exportacao.sql</code> no SQL
          Editor.
        </div>
      )}

      <div className="rounded-2xl p-5" style={{ background: cardBg, border }}>
        <h3
          className="font-bold flex items-center gap-2 mb-2"
          style={{ color: title }}
        >
          <Package size={18} color="#D4AF37" /> Exportar tudo
        </h3>
        <p className="text-sm mb-4" style={{ color: muted }}>
          Gera em segundo plano um arquivo .zip com petições e contratos
          (.docx), modelos (.docx), clientes (.xlsx/.csv) e anexos. Quando
          pronto, você recebe notificação no app e e-mail com link assinado
          válido por {EXPORT_LINK_DIAS} dias. Sócio fundador exporta o escritório; membro,
          só o que tem permissão. Após cancelamento ou bloqueio por falta de
          pagamento, os dados ficam {DIAS_RETENCAO_POS_CANCELAMENTO} dias
          disponíveis para exportação.
        </p>
        <button
          type="button"
          disabled={exportando}
          onClick={() => void solicitarExport()}
          className="btn-gold inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-70"
        >
          {exportando ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Download size={14} />
          )}
          Exportar tudo
        </button>

        {exports.length > 0 && (
          <div className="mt-4 space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide" style={{ color: muted }}>
              Solicitações recentes
            </p>
            {exports.slice(0, 5).map((e) => (
              <div
                key={e.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm"
                style={{ border: '1px solid rgba(255,255,255,0.06)' }}
              >
                <div>
                  <div style={{ color: title }}>
                    {e.status === 'pronto'
                      ? 'Pronto'
                      : e.status === 'processando' || e.status === 'pendente'
                        ? 'Em andamento…'
                        : e.status === 'expirado'
                          ? 'Expirado'
                          : e.status === 'erro'
                            ? 'Erro'
                            : e.status}
                    <span className="text-xs ml-2" style={{ color: muted }}>
                      · {e.escopo === 'escritorio' ? 'escritório' : 'membro'}
                    </span>
                  </div>
                  <div className="text-xs" style={{ color: muted }}>
                    {new Date(e.created_at).toLocaleString('pt-BR')}
                    {e.link_expira_em
                      ? ` · link até ${new Date(e.link_expira_em).toLocaleDateString('pt-BR')}`
                      : ''}
                    {e.erro_mensagem ? ` · ${e.erro_mensagem}` : ''}
                  </div>
                </div>
                {e.status === 'pronto' && (
                  <button
                    type="button"
                    disabled={baixandoId === e.id}
                    onClick={() => void baixarExport(e.id)}
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold"
                    style={{
                      background: 'rgba(212,175,55,0.15)',
                      border: '1px solid rgba(212,175,55,0.35)',
                      color: '#D4AF37',
                    }}
                  >
                    {baixandoId === e.id ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Download size={12} />
                    )}
                    Baixar
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl p-5" style={{ background: cardBg, border }}>
        <h3
          className="font-bold flex items-center gap-2 mb-2"
          style={{ color: title }}
        >
          <Shield size={18} color="#D4AF37" /> Retenção de anexos de clientes
        </h3>
        <p className="text-sm mb-4" style={{ color: muted }}>
          Enquanto o caso estiver ativo, os anexos permanecem. Após o
          encerramento (cliente arquivado), os anexos e resumos são excluídos
          automaticamente após o prazo abaixo. O sócio fundador recebe aviso 7 dias
          antes.
        </p>

        {!isOwner ? (
          <p className="text-sm" style={{ color: muted }}>
            Apenas o sócio fundador do escritório pode definir a retenção.
          </p>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm" style={{ color: muted }}>
              Meses após encerramento do caso
              <input
                type="number"
                min={1}
                max={120}
                value={meses}
                onChange={(e) => setMeses(Number(e.target.value) || 1)}
                className="mt-1 block w-28 rounded-xl px-3 py-2 text-sm"
                style={{
                  background: isLight ? '#F7F3EA' : 'rgba(0,0,0,0.35)',
                  border: '1px solid rgba(212,175,55,0.35)',
                  color: title,
                }}
              />
            </label>
            <button
              type="button"
              disabled={saving}
              onClick={() => void salvarRetencao()}
              className="btn-gold inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-70"
            >
              {saving ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Save size={14} />
              )}
              Salvar
            </button>
          </div>
        )}
      </div>

      {isOwner && (
        <div className="rounded-2xl p-5" style={{ background: cardBg, border }}>
          <h3
            className="font-bold flex items-center gap-2 mb-2"
            style={{ color: title }}
          >
            <Eye size={18} color="#D4AF37" /> Acessos a documentos sensíveis
          </h3>
          <p className="text-sm mb-4" style={{ color: muted }}>
            Registro de quem abriu laudos, perícias e CNIS neste escritório.
          </p>
          {carregandoAcessos ? (
            <div className="flex items-center gap-2 text-sm" style={{ color: muted }}>
              <Loader2 size={14} className="animate-spin" /> Carregando…
            </div>
          ) : acessos.length === 0 ? (
            <p className="text-sm" style={{ color: muted }}>
              Nenhum acesso registrado ainda.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {acessos.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl px-3 py-2 text-sm"
                  style={{ border: '1px solid rgba(255,255,255,0.06)' }}
                >
                  <div>
                    <div style={{ color: title }}>
                      {a.titulo || 'Documento'}{' '}
                      <span style={{ color: '#D4AF37' }}>
                        ({a.categoria}
                        {a.acao ? ` · ${a.acao}` : ''})
                      </span>
                    </div>
                    <div className="text-xs" style={{ color: muted }}>
                      {a.lawyer_nome || 'Advogado'}
                      {a.client_id ? ` · cliente ${a.client_id.slice(0, 8)}…` : ''}
                    </div>
                  </div>
                  <div className="text-xs" style={{ color: muted }}>
                    {new Date(a.created_at).toLocaleString('pt-BR')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="rounded-2xl p-5" style={{ background: cardBg, border }}>
        <h3
          className="font-bold flex items-center gap-2 mb-2"
          style={{ color: title }}
        >
          <Trash2 size={18} color="#D4AF37" /> Dados de exemplo
        </h3>
        <p className="text-sm mb-4" style={{ color: muted }}>
          Remove o cliente fictício &quot;Maria Exemplo&quot; e petições marcadas
          como exemplo. Eles não contam nas métricas do dashboard após a
          migration de exclusão; use este botão para limpar de vez.
        </p>
        <button
          type="button"
          onClick={() => void limparExemplos()}
          disabled={limpandoExemplos}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50"
          style={{
            border: '1px solid rgba(239,68,68,0.35)',
            color: '#EF4444',
            background: 'rgba(239,68,68,0.08)',
          }}
        >
          {limpandoExemplos ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <Trash2 size={15} />
          )}
          Limpar exemplos
        </button>
      </div>

      <div className="rounded-2xl p-5" style={{ background: cardBg, border }}>
        <h3 className="font-bold mb-2" style={{ color: title }}>
          Direitos e contato
        </h3>
        <p className="text-sm" style={{ color: muted }}>
          O escritório é o <strong style={{ color: title }}>controlador</strong>{' '}
          dos dados dos clientes; o Marple atua como{' '}
          <strong style={{ color: title }}>operador</strong>. Para exercer
          direitos do titular ou dúvidas:{' '}
          <span style={{ color: '#D4AF37' }}>privacidade@marple.com.br</span>.
          Na ficha do cliente use &quot;Apagar dados deste cliente&quot; para
          exclusão manual com confirmação dupla.
        </p>
      </div>
    </div>
  )
}
