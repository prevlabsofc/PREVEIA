'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import {
  Copy,
  FileUp,
  History,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Search,
  SearchCheck,
  Trash2,
  Users,
  Wand2,
  X,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { ModeloPessoalWizard } from '@/components/modelos/ModeloPessoalWizard'
import { GerarDocumentoModeloPessoal } from '@/components/modelos/GerarDocumentoModeloPessoal'
import { RevisarModeloModal } from '@/components/modelos/RevisarModeloModal'
import { AvisoClonagemInfo } from '@/components/modelos/AvisoClonagemInfo'
import { DetalhesTecnicos } from '@/components/ui/DetalhesTecnicos'
import { useProfile } from '@/components/providers/ProfileProvider'
import { isAdminConteudoLawyer } from '@/lib/auth/admin-conteudo'
import { ModeloEditor } from '@/components/modelos/ModeloEditor'
import {
  FLAG_REVISAO_VISUAL_PDF,
  precisaRevisaoVisual,
  rotuloAutorModelo,
  type ModeloPessoal,
  type ModeloPessoalUso,
  type RegraSecaoModelo,
  type VariavelModeloPessoal,
} from '@/lib/modelos-pessoais/client'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type Props = {
  isLight?: boolean
  lawyerId?: string
  autorNome?: string | null
}

export function MeusModelosSection({ isLight = false, lawyerId = '', autorNome = null }: Props) {
  const { profile } = useProfile()
  const verTecnicos = isAdminConteudoLawyer(profile)
  const [modelos, setModelos] = useState<ModeloPessoal[]>([])
  const [loading, setLoading] = useState(true)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [gerarModelo, setGerarModelo] = useState<ModeloPessoal | null>(null)
  const [revisarModelo, setRevisarModelo] = useState<ModeloPessoal | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [busca, setBusca] = useState('')
  const [renomeandoId, setRenomeandoId] = useState<string | null>(null)
  const [nomeEdit, setNomeEdit] = useState('')
  const [editCampos, setEditCampos] = useState<ModeloPessoal | null>(null)
  const [varsEdit, setVarsEdit] = useState<VariavelModeloPessoal[]>([])
  const [historico, setHistorico] = useState<{
    modelo: ModeloPessoal
    usos: ModeloPessoalUso[]
  } | null>(null)
  const [manualOpen, setManualOpen] = useState(false)
  const [manualBusy, setManualBusy] = useState(false)
  const [manualNome, setManualNome] = useState('')
  const [manualBeneficio, setManualBeneficio] = useState('')
  const [manualConteudo, setManualConteudo] = useState(
    'EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A)\n\n{{nome}}, CPF {{cpf}}, residente em {{endereco}}, NB {{nb}}, vem propor a presente ação.\n\nI — DOS FATOS\n\n[Narrar fatos do caso — a IA preenche com base nos documentos; não inventar.]\n\nII — DO DIREITO\n\n[Fundamentar com lei vigente.]\n\nIII — DOS PEDIDOS\n\n1. …\n\n{{comarca}}, {{data_hoje}}.\n\n{{nome_advogado}}\nOAB {{oab}}\n',
  )
  const [manualRegras, setManualRegras] = useState<RegraSecaoModelo[]>([
    {
      id: 'fatos',
      titulo: 'Dos fatos',
      deve: 'Narrar fatos com base nos documentos e campos {{nb}}, {{der}}.',
      nao_deve: 'Inventar datas, NB, valores ou nomes.',
    },
    {
      id: 'direito',
      titulo: 'Do direito',
      deve: 'Fundamentar com lei/jurisprudência vigente.',
      nao_deve: 'Citar súmulas canceladas ou lei revogada sem avisar.',
    },
    {
      id: 'pedidos',
      titulo: 'Dos pedidos',
      deve: 'Manter a estrutura de pedidos do escritório.',
      nao_deve: 'Remover pedidos fixos nem inventar pedidos incompatíveis.',
    },
  ])

  const corTexto = isLight ? '#1E1E1E' : '#fff'
  const corSec = isLight ? '#5E5E5E' : '#9ca3af'
  const painelBg = isLight ? '#F7F7F7' : 'rgba(0,0,0,0.35)'
  const borda = isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.08)'

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return modelos
    return modelos.filter(
      (m) =>
        m.nome.toLowerCase().includes(q) ||
        (m.autor_nome || '').toLowerCase().includes(q),
    )
  }, [modelos, busca])

  async function tokenAuth() {
    const { data: { session } } = await supabase.auth.getSession()
    return session?.access_token
  }

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) {
        setModelos([])
        return
      }
      const res = await fetch('/api/modelos-pessoais', {
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Falha ao listar')
      setModelos(json.modelos || [])
    } catch {
      setModelos([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2800)
    return () => clearTimeout(t)
  }, [toast])

  async function excluir(m: ModeloPessoal) {
    if (m.autor_id && lawyerId && m.autor_id !== lawyerId && m.lawyer_id !== lawyerId) {
      setToast('Só o autor pode excluir.')
      return
    }
    if (!confirm(`Excluir “${m.nome}”?`)) return
    setBusyId(m.id)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      const res = await fetch(`/api/modelos-pessoais/${m.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro')
      setModelos((prev) => prev.filter((x) => x.id !== m.id))
      setToast('Modelo excluído.')
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : 'Erro ao excluir')
    } finally {
      setBusyId(null)
    }
  }

  async function alternarVisibilidade(m: ModeloPessoal) {
    const next = m.visibilidade === 'escritorio' ? 'privado' : 'escritorio'
    setBusyId(m.id)
    try {
      const token = await tokenAuth()
      const res = await fetch(`/api/modelos-pessoais/${m.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ visibilidade: next }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro')
      setModelos((prev) => prev.map((x) => (x.id === m.id ? { ...x, ...json.modelo } : x)))
      setToast(next === 'escritorio' ? 'Liberado para o escritório.' : 'Modelo privado novamente.')
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : 'Erro')
    } finally {
      setBusyId(null)
    }
  }

  async function salvarNome(m: ModeloPessoal) {
    const nome = nomeEdit.trim()
    if (!nome) return
    setBusyId(m.id)
    try {
      const token = await tokenAuth()
      const res = await fetch(`/api/modelos-pessoais/${m.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ nome }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro')
      setModelos((prev) => prev.map((x) => (x.id === m.id ? { ...x, ...json.modelo } : x)))
      setRenomeandoId(null)
      setToast('Nome atualizado.')
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : 'Erro')
    } finally {
      setBusyId(null)
    }
  }

  async function duplicar(m: ModeloPessoal) {
    setBusyId(m.id)
    try {
      const token = await tokenAuth()
      const res = await fetch(`/api/modelos-pessoais/${m.id}/duplicar`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro')
      setToast('Modelo duplicado.')
      void carregar()
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : 'Erro ao duplicar')
    } finally {
      setBusyId(null)
    }
  }

  async function confirmarVisual(m: ModeloPessoal) {
    setBusyId(m.id)
    try {
      const token = await tokenAuth()
      const res = await fetch(`/api/modelos-pessoais/${m.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ revisao_visual_confirmada: true }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro')
      setModelos((prev) => prev.map((x) => (x.id === m.id ? { ...x, ...json.modelo } : x)))
      setToast('Visual confirmado.')
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : 'Erro')
    } finally {
      setBusyId(null)
    }
  }

  async function abrirHistorico(m: ModeloPessoal) {
    setBusyId(m.id)
    try {
      const token = await tokenAuth()
      const res = await fetch(`/api/modelos-pessoais/${m.id}?usos=1`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro')
      setHistorico({ modelo: m, usos: json.usos || [] })
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : 'Erro ao carregar histórico')
    } finally {
      setBusyId(null)
    }
  }

  async function salvarCampos() {
    if (!editCampos) return
    setBusyId(editCampos.id)
    try {
      const token = await tokenAuth()
      const res = await fetch(`/api/modelos-pessoais/${editCampos.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ variaveis: varsEdit }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro')
      setModelos((prev) =>
        prev.map((x) => (x.id === editCampos.id ? { ...x, ...json.modelo } : x)),
      )
      setEditCampos(null)
      setToast('Campos atualizados.')
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : 'Erro')
    } finally {
      setBusyId(null)
    }
  }

  async function salvarManual() {
    if (!manualConteudo.trim()) {
      setToast('Escreva o conteúdo do modelo.')
      return
    }
    setManualBusy(true)
    try {
      const token = await tokenAuth()
      const res = await fetch('/api/modelos-pessoais/criar', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          nome: manualNome.trim() || undefined,
          beneficio: manualBeneficio.trim() || 'Petição previdenciária',
          conteudo: manualConteudo,
          regras_secoes: manualRegras,
          visibilidade: 'escritorio',
          origem: 'manual',
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro ao criar')
      setManualOpen(false)
      setToast('Modelo do escritório criado.')
      void carregar()
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : 'Erro ao criar modelo')
    } finally {
      setManualBusy(false)
    }
  }

  return (
    <section id="modelos-escritorio" className="mb-10 scroll-mt-24">
      {/* âncora legada */}
      <div id="meus-modelos" className="sr-only" aria-hidden />
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2" style={{ color: corTexto }}>
            <Wand2 size={20} color="#D4AF37" /> Modelos do escritório
          </h2>
          <p className="text-xs mt-1" style={{ color: corSec }}>
            Crie modelos do escritório pelo chat, por envio de arquivo ou à mão — sem guardar dados pessoais do cliente.
          </p>
        </div>
      </div>

      {verTecnicos ? (
        <DetalhesTecnicos forcarAberto isLight={isLight} className="mb-3 max-w-2xl">
          <p className="text-xs mb-2" style={{ color: corSec }}>
            Clonagem DOCX, campos {'{{variáveis}}'} e fila de correção para aprovar revisões.
          </p>
          <AvisoClonagemInfo isLight={isLight} />
        </DetalhesTecnicos>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative flex-1 min-w-[180px] max-w-sm">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: corSec }}
          />
          <input
            className="w-full pl-9 pr-3 py-2 rounded-xl text-sm"
            style={{
              background: isLight ? '#F7F7F7' : 'rgba(255,255,255,0.04)',
              border: isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.08)',
              color: corTexto,
            }}
            placeholder="Buscar modelo…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold"
          style={{
            background: isLight ? '#F7F7F7' : 'rgba(255,255,255,0.04)',
            border: isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.1)',
            color: corTexto,
          }}
          onClick={() => setManualOpen(true)}
        >
          <Plus size={14} /> Criar à mão
        </button>
        <button
          type="button"
          className="btn-gold inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold"
          onClick={() => setWizardOpen(true)}
        >
          <FileUp size={14} /> Clonar de arquivo
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="animate-spin" size={22} color="#D4AF37" />
        </div>
      ) : filtrados.length === 0 ? (
        <GlassCard intensity={0.25} style={{ padding: 28 }}>
          <p className="text-sm" style={{ color: corSec }}>
            {busca
              ? 'Nenhum modelo encontrado com esse termo.'
              : 'Nenhum modelo do escritório ainda. Crie à mão, clone um .docx/PDF ou peça no chat: “clone esta petição em modelo”.'}
          </p>
        </GlassCard>
      ) : (
        <div
          className="grid gap-3 w-full min-w-0"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))' }}
        >
          {filtrados.map((m) => {
            const ehAutor = !lawyerId || m.autor_id === lawyerId || m.lawyer_id === lawyerId
            const busy = busyId === m.id
            const revisao = precisaRevisaoVisual(m)
            return (
              <GlassCard
                key={m.id}
                intensity={0.35}
                className="min-w-0 w-full"
                style={{ padding: 18, overflow: 'visible' }}
                contentClassName="min-w-0 w-full"
              >
                <div className="flex items-start justify-between gap-2 mb-2 min-w-0 w-full">
                  <div className="min-w-0 flex-1 w-full">
                    {renomeandoId === m.id ? (
                      <div className="flex gap-1 min-w-0">
                        <input
                          className="flex-1 min-w-0 px-2 py-1 rounded-lg text-sm"
                          style={{
                            background: isLight ? '#fff' : 'rgba(0,0,0,0.3)',
                            border: '1px solid rgba(212,175,55,0.4)',
                            color: corTexto,
                          }}
                          value={nomeEdit}
                          onChange={(e) => setNomeEdit(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void salvarNome(m)
                          }}
                          autoFocus
                        />
                        <button
                          type="button"
                          className="text-xs font-bold px-2"
                          style={{ color: '#D4AF37' }}
                          onClick={() => void salvarNome(m)}
                        >
                          OK
                        </button>
                      </div>
                    ) : (
                      <h3
                        className="font-bold min-w-0 w-full"
                        style={{ color: corTexto, overflowWrap: 'anywhere', whiteSpace: 'normal' }}
                      >
                        {m.nome}
                      </h3>
                    )}
                    <p className="text-[11px] mt-0.5" style={{ color: '#D4AF37' }}>
                      {rotuloAutorModelo(m.autor_nome)}
                    </p>
                  </div>
                  <span
                    className="text-[10px] px-2 py-0.5 rounded-full flex-shrink-0 inline-flex items-center gap-1"
                    style={{
                      background: m.visibilidade === 'escritorio' ? 'rgba(34,197,94,0.12)' : 'rgba(255,255,255,0.06)',
                      color: m.visibilidade === 'escritorio' ? '#22C55E' : corSec,
                    }}
                  >
                    {m.visibilidade === 'escritorio' ? <Users size={10} /> : <Lock size={10} />}
                    {m.visibilidade === 'escritorio' ? 'Escritório' : 'Privado'}
                  </span>
                </div>
                <p className="text-[10px] mb-3" style={{ color: '#777' }}>
                  v{m.versao} · {m.status}
                  {revisao ? ` · ${FLAG_REVISAO_VISUAL_PDF}` : m.aviso_pdf ? ' · PDF' : ''}
                  {' · '}
                  {(m.variaveis || []).length} campos
                  {typeof m.usos_count === 'number' ? ` · ${m.usos_count} uso(s)` : ''}
                </p>
                <div className="flex flex-wrap gap-1.5 min-w-0 w-full">
                  {m.status === 'aprovado' && (
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-lg text-xs font-bold"
                      style={{ background: 'rgba(212,175,55,0.16)', color: '#D4AF37' }}
                      onClick={() => setGerarModelo(m)}
                    >
                      Usar modelo
                    </button>
                  )}
                  {ehAutor && revisao && (
                    <button
                      type="button"
                      disabled={busy}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                      style={{ background: 'rgba(245,158,11,0.15)', color: '#F59E0B' }}
                      onClick={() => void confirmarVisual(m)}
                    >
                      Confirmar visual
                    </button>
                  )}
                  {ehAutor && (
                    <button
                      type="button"
                      disabled={busy}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs"
                      style={{ border: '1px solid rgba(212,175,55,0.28)', color: '#D4AF37' }}
                      onClick={() => setRevisarModelo(m)}
                      title="Revisar modelo"
                    >
                      <SearchCheck size={12} /> Revisar modelo
                    </button>
                  )}
                  {ehAutor && (
                    <button
                      type="button"
                      disabled={busy}
                      className="px-3 py-1.5 rounded-lg text-xs"
                      style={{ border: '1px solid rgba(255,255,255,0.1)', color: corSec }}
                      onClick={() => void alternarVisibilidade(m)}
                    >
                      {m.visibilidade === 'escritorio' ? 'Tornar privado' : 'Liberar escritório'}
                    </button>
                  )}
                  {ehAutor && (
                    <button
                      type="button"
                      className="p-1.5 rounded-lg"
                      style={{ color: corSec }}
                      title="Renomear"
                      onClick={() => {
                        setRenomeandoId(m.id)
                        setNomeEdit(m.nome)
                      }}
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                  {ehAutor && (
                    <button
                      type="button"
                      className="p-1.5 rounded-lg"
                      style={{ color: corSec }}
                      title="Editar campos"
                      onClick={() => {
                        setEditCampos(m)
                        setVarsEdit([...(m.variaveis || [])])
                      }}
                    >
                      <Wand2 size={14} />
                    </button>
                  )}
                  {ehAutor && (
                    <button
                      type="button"
                      disabled={busy}
                      className="p-1.5 rounded-lg"
                      style={{ color: corSec }}
                      title="Duplicar"
                      onClick={() => void duplicar(m)}
                    >
                      <Copy size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    className="p-1.5 rounded-lg"
                    style={{ color: corSec }}
                    title="Histórico de uso"
                    onClick={() => void abrirHistorico(m)}
                  >
                    <History size={14} />
                  </button>
                  {ehAutor && (
                    <button
                      type="button"
                      disabled={busy}
                      className="p-1.5 rounded-lg"
                      style={{ color: '#EF4444' }}
                      onClick={() => void excluir(m)}
                      title="Excluir"
                    >
                      {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    </button>
                  )}
                </div>
              </GlassCard>
            )
          })}
        </div>
      )}

      <ModeloPessoalWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        isLight={isLight}
        autorNome={autorNome}
        onSalvo={() => {
          setToast('Modelo aprovado e salvo.')
          void carregar()
        }}
      />

      {gerarModelo && (
        <GerarDocumentoModeloPessoal
          open={Boolean(gerarModelo)}
          onClose={() => setGerarModelo(null)}
          modelo={gerarModelo}
          isLight={isLight}
        />
      )}

      {revisarModelo && (
        <RevisarModeloModal
          open={Boolean(revisarModelo)}
          modelo={revisarModelo}
          isLight={isLight}
          onClose={() => setRevisarModelo(null)}
          onAtualizado={(m) => {
            setRevisarModelo(m)
            setModelos((prev) => prev.map((x) => (x.id === m.id ? { ...x, ...m } : x)))
            setToast('Modelo atualizado após revisão.')
          }}
        />
      )}

      {editCampos && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.55)' }}
          onClick={() => setEditCampos(null)}
        >
          <div
            className="w-full max-w-lg max-h-[85vh] overflow-hidden rounded-2xl flex flex-col"
            style={{ background: isLight ? '#fff' : '#141820', border: borda }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 font-bold text-sm" style={{ color: corTexto }}>
              Campos do modelo — {editCampos.nome}
            </div>
            <div className="flex-1 overflow-y-auto px-4 space-y-2 pb-3">
              {varsEdit.map((v, idx) => (
                <div
                  key={`${v.chave}-${idx}`}
                  className="p-3 rounded-xl space-y-2"
                  style={{ background: painelBg, border: borda }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      className="flex-1 text-xs px-2 py-1 rounded-lg"
                      style={{ background: 'transparent', border: borda, color: corTexto }}
                      value={v.rotulo}
                      onChange={(e) => {
                        const next = [...varsEdit]
                        next[idx] = { ...v, rotulo: e.target.value }
                        setVarsEdit(next)
                      }}
                    />
                    <label className="flex items-center gap-1 text-[10px]" style={{ color: corSec }}>
                      <input
                        type="checkbox"
                        checked={v.variavel !== false}
                        onChange={(e) => {
                          const next = [...varsEdit]
                          next[idx] = { ...v, variavel: e.target.checked }
                          setVarsEdit(next)
                        }}
                      />
                      Variável
                    </label>
                  </div>
                  <p className="text-[10px]" style={{ color: corSec }}>
                    Ex.: {v.valor_exemplo || '—'}
                  </p>
                </div>
              ))}
            </div>
            <div className="px-4 py-3 flex justify-end gap-2">
              <button type="button" className="text-xs px-3 py-2" style={{ color: corSec }} onClick={() => setEditCampos(null)}>
                Cancelar
              </button>
              <button type="button" className="btn-gold px-4 py-2 rounded-xl text-xs font-bold" onClick={() => void salvarCampos()}>
                Salvar campos
              </button>
            </div>
          </div>
        </div>
      )}

      {manualOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.55)' }}
          onClick={() => !manualBusy && setManualOpen(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] overflow-hidden rounded-2xl flex flex-col"
            style={{ background: isLight ? '#fff' : '#141820', border: borda }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 flex items-center justify-between gap-2 border-b" style={{ borderColor: isLight ? '#E8E8E8' : 'rgba(255,255,255,0.08)' }}>
              <div>
                <h3 className="font-bold text-sm" style={{ color: corTexto }}>
                  Criar modelo do escritório à mão
                </h3>
                <p className="text-[11px] mt-0.5" style={{ color: corSec }}>
                  Estrutura fixa + inserir campo pelo menu + regras do que a IA deve/não deve escrever.
                </p>
              </div>
              <button type="button" onClick={() => setManualOpen(false)} aria-label="Fechar">
                <X size={18} color={corSec} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs" style={{ color: corSec }}>
                  Nome do modelo
                  <input
                    className="mt-1 w-full px-3 py-2 rounded-xl text-sm"
                    style={{
                      background: painelBg,
                      border: borda,
                      color: corTexto,
                    }}
                    value={manualNome}
                    onChange={(e) => setManualNome(e.target.value)}
                    placeholder="Ex.: SM rural — JEF"
                  />
                </label>
                <label className="block text-xs" style={{ color: corSec }}>
                  Benefício / tipo
                  <input
                    className="mt-1 w-full px-3 py-2 rounded-xl text-sm"
                    style={{
                      background: painelBg,
                      border: borda,
                      color: corTexto,
                    }}
                    value={manualBeneficio}
                    onChange={(e) => setManualBeneficio(e.target.value)}
                    placeholder="Ex.: salário-maternidade rural"
                  />
                </label>
              </div>
              <ModeloEditor
                value={manualConteudo}
                onChange={setManualConteudo}
                tipo="peticao"
                isLight={isLight}
                minHeight={280}
                placeholder="Textos fixos + {{nome}}, {{cpf}}, {{nb}}, {{endereco}}…"
              />
              <div>
                <p className="text-xs font-bold mb-2" style={{ color: corTexto }}>
                  Regras da IA por seção
                </p>
                <div className="space-y-2">
                  {manualRegras.map((r, idx) => (
                    <div
                      key={r.id}
                      className="rounded-xl p-3 space-y-2"
                      style={{ background: painelBg, border: borda }}
                    >
                      <input
                        className="w-full text-xs font-semibold bg-transparent outline-none"
                        style={{ color: corTexto }}
                        value={r.titulo}
                        onChange={(e) => {
                          const next = [...manualRegras]
                          next[idx] = { ...r, titulo: e.target.value }
                          setManualRegras(next)
                        }}
                      />
                      <textarea
                        className="w-full text-[11px] rounded-lg px-2 py-1.5 outline-none resize-y"
                        style={{ background: isLight ? '#fff' : 'rgba(0,0,0,0.25)', color: corTexto, border: borda }}
                        rows={2}
                        placeholder="A IA DEVE…"
                        value={r.deve}
                        onChange={(e) => {
                          const next = [...manualRegras]
                          next[idx] = { ...r, deve: e.target.value }
                          setManualRegras(next)
                        }}
                      />
                      <textarea
                        className="w-full text-[11px] rounded-lg px-2 py-1.5 outline-none resize-y"
                        style={{ background: isLight ? '#fff' : 'rgba(0,0,0,0.25)', color: corTexto, border: borda }}
                        rows={2}
                        placeholder="A IA NÃO DEVE…"
                        value={r.nao_deve}
                        onChange={(e) => {
                          const next = [...manualRegras]
                          next[idx] = { ...r, nao_deve: e.target.value }
                          setManualRegras(next)
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-4 py-3 flex justify-end gap-2 border-t" style={{ borderColor: isLight ? '#E8E8E8' : 'rgba(255,255,255,0.08)' }}>
              <button
                type="button"
                className="text-xs px-3 py-2"
                style={{ color: corSec }}
                disabled={manualBusy}
                onClick={() => setManualOpen(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-gold px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2"
                disabled={manualBusy}
                onClick={() => void salvarManual()}
              >
                {manualBusy ? <Loader2 size={14} className="animate-spin" /> : null}
                Salvar modelo
              </button>
            </div>
          </div>
        </div>
      )}

      {historico && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.55)' }}
          onClick={() => setHistorico(null)}
        >
          <div
            className="w-full max-w-md max-h-[80vh] overflow-hidden rounded-2xl flex flex-col"
            style={{ background: isLight ? '#fff' : '#141820', border: borda }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 font-bold text-sm" style={{ color: corTexto }}>
              Histórico — {historico.modelo.nome}
            </div>
            <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2">
              {historico.usos.length === 0 ? (
                <p className="text-xs" style={{ color: corSec }}>Ainda não foi gerado para nenhum cliente.</p>
              ) : (
                historico.usos.map((u) => (
                  <div key={u.id} className="text-xs p-2 rounded-lg" style={{ background: painelBg, color: corTexto }}>
                    <strong>{u.cliente_nome || 'Sem cliente'}</strong>
                    <span style={{ color: corSec }}>
                      {' '}· {u.formato} · {new Date(u.created_at).toLocaleString('pt-BR')}
                    </span>
                  </div>
                ))
              )}
            </div>
            <button type="button" className="mx-4 mb-4 text-xs py-2" style={{ color: corSec }} onClick={() => setHistorico(null)}>
              Fechar
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div
          className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl text-xs font-medium"
          style={{
            background: 'rgba(40,30,10,0.96)',
            border: '1px solid rgba(212,175,55,0.45)',
            color: '#F0D060',
          }}
        >
          {toast}
        </div>
      )}
    </section>
  )
}
