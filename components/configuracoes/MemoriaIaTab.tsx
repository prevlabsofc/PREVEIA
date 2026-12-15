'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Brain,
  Check,
  Loader2,
  Pencil,
  Share2,
  Trash2,
  X,
} from 'lucide-react'
import { showToast } from '@/lib/ui/toast'
import {
  TIPOS_MEMORIA,
  type PreferenciasMemoria,
  type TipoMemoria,
  rotuloTipoMemoria,
} from '@/lib/ia/memoria'

type ItemUi = {
  id: string
  tipo: TipoMemoria
  tipo_peca: string | null
  beneficio: string | null
  conteudo: string
  compartilhado: boolean
  origem: 'automatico' | 'manual'
  rotulo: string
  proprio: boolean
  updated_at: string
}

type Props = { isLight: boolean }

const AVISO_MIGRATION =
  'Preferência salva na sessão; aplique a migration no Supabase para persistir.'

export function MemoriaIaTab({ isLight }: Props) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [warning, setWarning] = useState('')
  const [prefs, setPrefs] = useState<PreferenciasMemoria>({
    ia_aprender: true,
    ia_compartilhar_memoria_escritorio: false,
  })
  const [itens, setItens] = useState<ItemUi[]>([])
  const [podeCompartilhar, setPodeCompartilhar] = useState(false)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [editTexto, setEditTexto] = useState('')
  const [filtroTipo, setFiltroTipo] = useState<TipoMemoria | 'todos'>('todos')
  const [novoAberto, setNovoAberto] = useState(false)
  const [novoTipo, setNovoTipo] = useState<TipoMemoria>('preferencia')
  const [novoTexto, setNovoTexto] = useState('')

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#888'
  const cardBg = isLight ? '#fff' : 'rgba(255,255,255,0.03)'
  const border = '1px solid rgba(212,175,55,0.25)'

  const aplicarAvisoMigration = useCallback(
    (pendente: boolean, superAdmin: boolean) => {
      if (pendente && superAdmin) {
        setWarning(AVISO_MIGRATION)
      } else {
        setWarning('')
      }
    },
    [],
  )

  const carregar = useCallback(async () => {
    try {
      const res = await fetch('/api/ia-memoria')
      if (!res.ok) {
        setWarning('Não foi possível carregar a memória. Aplique a migration no Supabase.')
        return
      }
      const json = await res.json()
      if (json.preferencias) setPrefs(json.preferencias)
      setItens(Array.isArray(json.itens) ? json.itens : [])
      setPodeCompartilhar(Boolean(json.podeCompartilharEscritorio))
      const superAdmin = Boolean(json.isSuperAdmin)
      setIsSuperAdmin(superAdmin)
      aplicarAvisoMigration(Boolean(json.migrationPendente), superAdmin)
    } catch {
      setWarning('Falha de rede ao carregar a memória.')
    } finally {
      setLoading(false)
    }
  }, [aplicarAvisoMigration])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function salvarPrefs(next: PreferenciasMemoria) {
    const prev = prefs
    setSaving(true)
    // Estado otimista independente por checkbox — não refetch após salvar.
    setPrefs(next)
    try {
      const res = await fetch('/api/ia-memoria', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acao: 'preferencias', ...next }),
      })
      const json = await res.json().catch(() => ({}))

      if (res.status === 403) {
        setPrefs(prev)
        showToast(
          typeof json.error === 'string' && json.error.trim()
            ? json.error
            : 'Só o sócio fundador ou administrador pode ativar',
        )
        return
      }

      if (!res.ok) {
        setPrefs(prev)
        showToast(
          typeof json.error === 'string' && json.error.trim()
            ? json.error
            : 'Não foi possível salvar a preferência.',
        )
        return
      }

      // Não sobrescrever com valor stale do load inicial: manter `next`.
      // Só sincroniza se o servidor devolveu preferências coerentes (sem warning de migration).
      if (json.preferencias && !json.warning && !json.migrationPendente) {
        setPrefs(json.preferencias)
      }

      const pendente = Boolean(json.migrationPendente || json.warning === 'migration_pendente')
      const superAdmin = json.isSuperAdmin !== undefined ? Boolean(json.isSuperAdmin) : isSuperAdmin
      aplicarAvisoMigration(pendente, superAdmin)

      if (json.error && !pendente && podeCompartilhar) {
        showToast(String(json.error))
      }

      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } finally {
      setSaving(false)
    }
  }

  async function apagar(id: string) {
    if (!confirm('Apagar este item da memória?')) return
    const res = await fetch('/api/ia-memoria', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao: 'apagar', id }),
    })
    if (!res.ok) {
      showToast('Não foi possível apagar.')
      return
    }
    setItens((prev) => prev.filter((i) => i.id !== id))
  }

  async function esquecerTudo() {
    if (
      !confirm(
        'Apagar TODA a memória aprendida? Esta ação não remove Meus modelos nem petições.',
      )
    ) {
      return
    }
    const res = await fetch('/api/ia-memoria', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao: 'esquecer_tudo' }),
    })
    if (!res.ok) {
      showToast('Não foi possível esquecer tudo.')
      return
    }
    setItens([])
    showToast('Memória apagada.')
  }

  async function salvarEdicao() {
    if (!editId) return
    const res = await fetch('/api/ia-memoria', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        acao: 'atualizar',
        id: editId,
        conteudo: editTexto,
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.item) {
      showToast(json.error || 'Falha ao salvar.')
      return
    }
    setItens((prev) => prev.map((i) => (i.id === editId ? { ...i, ...json.item } : i)))
    setEditId(null)
    setEditTexto('')
    showToast('Item atualizado (prioridade manual).')
  }

  async function toggleCompartilharItem(item: ItemUi) {
    if (!item.proprio) return
    const res = await fetch('/api/ia-memoria', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        acao: 'atualizar',
        id: item.id,
        compartilhado: !item.compartilhado,
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.item) {
      showToast(json.error || 'Falha ao alterar compartilhamento.')
      return
    }
    setItens((prev) => prev.map((i) => (i.id === item.id ? { ...i, ...json.item } : i)))
  }

  async function criarManual() {
    if (!novoTexto.trim()) return
    const res = await fetch('/api/ia-memoria', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tipo: novoTipo,
        conteudo: novoTexto.trim(),
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.item) {
      showToast(json.error || 'Falha ao criar.')
      return
    }
    setItens((prev) => [json.item, ...prev])
    setNovoTexto('')
    setNovoAberto(false)
    showToast('Preferência manual salva.')
  }

  const filtrados =
    filtroTipo === 'todos' ? itens : itens.filter((i) => i.tipo === filtroTipo)

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs py-4" style={{ color: muted }}>
        <Loader2 size={14} className="animate-spin" /> Carregando memória da IA…
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h3
          className="font-bold text-sm mb-1 flex items-center gap-2"
          style={{ color: title }}
        >
          <Brain size={16} style={{ color: '#D4AF37' }} />
          Memória da IA
        </h3>
        <p className="text-xs" style={{ color: muted }}>
          A IA aprende com seus modelos e correções — só padrões jurídicos, nunca dados
          pessoais de clientes (LGPD). Edições manuais têm prioridade sobre o aprendido
          automaticamente.
        </p>
      </div>

      {warning && (
        <p
          className="text-xs rounded-lg px-3 py-2"
          style={{
            background: 'rgba(239,68,68,0.08)',
            color: isLight ? '#991B1B' : '#FCA5A5',
            border: '1px solid rgba(239,68,68,0.3)',
          }}
        >
          {warning}
        </p>
      )}

      <label
        className="flex items-start gap-3 p-4 rounded-xl cursor-pointer"
        style={{ background: cardBg, border }}
      >
        <input
          type="checkbox"
          checked={prefs.ia_aprender}
          disabled={saving}
          onChange={(e) =>
            void salvarPrefs({ ...prefs, ia_aprender: e.target.checked })
          }
          style={{ marginTop: 3, accentColor: '#D4AF37' }}
        />
        <span>
          <span className="text-sm font-medium" style={{ color: title }}>
            Aprender com meus modelos e correções
          </span>
          <span className="block text-xs mt-1" style={{ color: muted }}>
            Ligado por padrão. Quando ativo, a IA guarda estilo, teses e o que você
            aprovou ou rejeitou na revisão — sem nomes, CPF ou endereços de clientes.
          </span>
        </span>
      </label>

      <label
        className={`flex items-start gap-3 p-4 rounded-xl ${
          podeCompartilhar && !saving ? 'cursor-pointer' : 'cursor-not-allowed opacity-80'
        }`}
        style={{ background: cardBg, border }}
      >
        <input
          type="checkbox"
          checked={prefs.ia_compartilhar_memoria_escritorio}
          disabled={!podeCompartilhar || saving}
          onChange={(e) =>
            void salvarPrefs({
              ...prefs,
              ia_compartilhar_memoria_escritorio: e.target.checked,
            })
          }
          style={{ marginTop: 3, accentColor: '#D4AF37' }}
        />
        <span>
          <span
            className="text-sm font-medium flex items-center gap-1.5"
            style={{ color: title }}
          >
            <Share2 size={14} /> Usar meus modelos e estilo como padrão do escritório
          </span>
          <span className="block text-xs mt-1" style={{ color: muted }}>
            {podeCompartilhar
              ? 'Membros passam a ler itens compartilhados na geração de petições.'
              : 'Só o sócio fundador ou administrador pode ativar'}
          </span>
        </span>
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <select
          className="input-glass text-xs px-3 py-2 rounded-lg"
          value={filtroTipo}
          onChange={(e) =>
            setFiltroTipo(e.target.value as TipoMemoria | 'todos')
          }
        >
          <option value="todos">Todos os tipos</option>
          {TIPOS_MEMORIA.map((t) => (
            <option key={t} value={t}>
              {rotuloTipoMemoria(t)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="text-xs font-bold px-3 py-2 rounded-lg"
          style={{
            background: 'rgba(212,175,55,0.15)',
            color: '#D4AF37',
            border,
          }}
          onClick={() => setNovoAberto((v) => !v)}
        >
          + Preferência manual
        </button>
        <button
          type="button"
          className="text-xs px-3 py-2 rounded-lg ml-auto"
          style={{ color: isLight ? '#991B1B' : '#FCA5A5' }}
          onClick={() => void esquecerTudo()}
          disabled={!itens.length}
        >
          Esquecer tudo
        </button>
        {saving && <Loader2 size={14} className="animate-spin" style={{ color: muted }} />}
        {saved && (
          <span className="text-xs flex items-center gap-1" style={{ color: '#22c55e' }}>
            <Check size={12} /> Salvo
          </span>
        )}
      </div>

      {novoAberto && (
        <div className="p-4 rounded-xl space-y-2" style={{ background: cardBg, border }}>
          <select
            className="input-glass text-xs px-3 py-2 rounded-lg w-full"
            value={novoTipo}
            onChange={(e) => setNovoTipo(e.target.value as TipoMemoria)}
          >
            {TIPOS_MEMORIA.map((t) => (
              <option key={t} value={t}>
                {rotuloTipoMemoria(t)}
              </option>
            ))}
          </select>
          <textarea
            className="input-glass text-sm w-full px-3 py-2 rounded-lg min-h-[80px]"
            placeholder="Ex.: Prefere citar a Súmula 149 do STJ em SM rural; não usar pedido de danos morais."
            value={novoTexto}
            onChange={(e) => setNovoTexto(e.target.value)}
          />
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              className="text-xs px-3 py-1.5"
              style={{ color: muted }}
              onClick={() => setNovoAberto(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="text-xs font-bold px-3 py-1.5 rounded-lg"
              style={{ background: '#D4AF37', color: '#18213A' }}
              onClick={() => void criarManual()}
            >
              Salvar
            </button>
          </div>
        </div>
      )}

      {!filtrados.length ? (
        <p className="text-xs py-6 text-center" style={{ color: muted }}>
          Ainda não há nada aprendido. Clone um modelo em Meus modelos ou aprove/rejeite
          sugestões no assistente de petição.
        </p>
      ) : (
        <ul className="space-y-2">
          {filtrados.map((item) => (
            <li
              key={item.id}
              className="p-3 rounded-xl"
              style={{ background: cardBg, border }}
            >
              <div className="flex items-start justify-between gap-2 mb-1">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold" style={{ color: '#D4AF37' }}>
                    {item.rotulo}
                  </div>
                  <div className="text-[10px]" style={{ color: muted }}>
                    {item.origem === 'manual' ? 'Prioridade manual' : 'Aprendido automaticamente'}
                    {item.compartilhado ? ' · escritório' : ''}
                    {!item.proprio ? ' · de colega' : ''}
                  </div>
                </div>
                {item.proprio && (
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      title={item.compartilhado ? 'Deixar de compartilhar' : 'Compartilhar'}
                      className="p-1.5 rounded-lg"
                      style={{ color: muted }}
                      onClick={() => void toggleCompartilharItem(item)}
                    >
                      <Share2 size={14} style={{ opacity: item.compartilhado ? 1 : 0.5 }} />
                    </button>
                    <button
                      type="button"
                      title="Editar"
                      className="p-1.5 rounded-lg"
                      style={{ color: muted }}
                      onClick={() => {
                        setEditId(item.id)
                        setEditTexto(item.conteudo)
                      }}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      title="Apagar"
                      className="p-1.5 rounded-lg"
                      style={{ color: muted }}
                      onClick={() => void apagar(item.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
              {editId === item.id ? (
                <div className="space-y-2 mt-2">
                  <textarea
                    className="input-glass text-sm w-full px-3 py-2 rounded-lg min-h-[72px]"
                    value={editTexto}
                    onChange={(e) => setEditTexto(e.target.value)}
                  />
                  <div className="flex gap-2 justify-end">
                    <button
                      type="button"
                      className="p-1.5"
                      style={{ color: muted }}
                      onClick={() => setEditId(null)}
                    >
                      <X size={14} />
                    </button>
                    <button
                      type="button"
                      className="text-xs font-bold px-3 py-1.5 rounded-lg"
                      style={{ background: '#D4AF37', color: '#18213A' }}
                      onClick={() => void salvarEdicao()}
                    >
                      Salvar
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs leading-relaxed" style={{ color: isLight ? '#333' : '#ccc' }}>
                  {item.conteudo}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
