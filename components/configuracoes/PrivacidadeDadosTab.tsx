'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Shield, Eye, Save } from 'lucide-react'
import { showToast } from '@/lib/ui/toast'
import { RETENCAO_MESES_PADRAO } from '@/lib/lgpd/constantes'

type Props = { isLight: boolean }

type AcessoItem = {
  id: string
  titulo: string | null
  categoria: string
  created_at: string
  lawyer_nome: string | null
  client_id: string | null
}

export function PrivacidadeDadosTab({ isLight }: Props) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [isOwner, setIsOwner] = useState(false)
  const [meses, setMeses] = useState(RETENCAO_MESES_PADRAO)
  const [migrationPendente, setMigrationPendente] = useState(false)
  const [acessos, setAcessos] = useState<AcessoItem[]>([])
  const [carregandoAcessos, setCarregandoAcessos] = useState(false)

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

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    if (isOwner) void carregarAcessos()
  }, [isOwner, carregarAcessos])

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
          automaticamente após o prazo abaixo. O dono recebe aviso 7 dias
          antes.
        </p>

        {!isOwner ? (
          <p className="text-sm" style={{ color: muted }}>
            Apenas o dono do escritório pode definir a retenção.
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
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold"
              style={{
                background: 'linear-gradient(135deg, #D4AF37, #F0D060)',
                color: '#000',
                opacity: saving ? 0.7 : 1,
              }}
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
                      <span style={{ color: '#D4AF37' }}>({a.categoria})</span>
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
