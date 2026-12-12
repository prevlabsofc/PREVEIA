'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { showToast } from '@/lib/ui/toast'
import { formatarBytes, rotuloTipoArquivo } from '@/lib/armazenamento/format'
import {
  HREF_COMPRAR_ESPACO,
  MSG_ESPACO_CHEIO,
  type ArquivoArmazenamento,
} from '@/lib/armazenamento/tipos'
import { AvisoEspaco } from '@/components/armazenamento/AvisoEspaco'
import { nivelAvisoEspaco } from '@/lib/armazenamento/format'

type UsoResumo = {
  bytes_usados: number
  limite_bytes: number
  pct: number
  aviso80: boolean
  aviso95: boolean
  cheio: boolean
  usadoLabel: string
  limiteLabel: string
  planNome: string
  detalhe: {
    pdf: { bytes: number; label: string }
    imagens: { bytes: number; label: string }
    documentos: { bytes: number; label: string }
    outros: { bytes: number; label: string }
  }
}

type MemoriaResumo = {
  cheia: boolean
  usados: number
  limite: number | null
  aviso80?: boolean
  aviso95?: boolean
  message?: string
}

type Props = { isLight: boolean }

export function ArmazenamentoTab({ isLight }: Props) {
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [uso, setUso] = useState<UsoResumo | null>(null)
  const [memoria, setMemoria] = useState<MemoriaResumo | null>(null)
  const [maiores, setMaiores] = useState<ArquivoArmazenamento[]>([])
  const [antigos, setAntigos] = useState<ArquivoArmazenamento[]>([])
  const [lixeira, setLixeira] = useState<ArquivoArmazenamento[]>([])
  const [lista, setLista] = useState<'maiores' | 'antigos' | 'lixeira'>('maiores')
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [filtroCliente, setFiltroCliente] = useState('')
  const [aviso, setAviso] = useState('')

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#888'
  const cardBg = isLight ? '#fff' : 'rgba(255,255,255,0.03)'
  const border = '1px solid rgba(212,175,55,0.25)'

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const qs = filtroCliente.trim()
        ? `?vista=resumo&client_id=${encodeURIComponent(filtroCliente.trim())}`
        : '?vista=resumo'
      const res = await fetch(`/api/armazenamento${qs}`)
      if (!res.ok) {
        setAviso(
          'Não foi possível carregar o armazenamento. Aplique a migration no Supabase.',
        )
        return
      }
      const json = await res.json()
      setUso(json.uso || null)
      setMemoria(json.memoria || null)
      setMaiores(Array.isArray(json.maiores) ? json.maiores : [])
      setAntigos(Array.isArray(json.antigos) ? json.antigos : [])
      setLixeira(Array.isArray(json.lixeira) ? json.lixeira : [])
      setAviso('')
      setSelecionados(new Set())
    } catch {
      setAviso('Falha de rede ao carregar o armazenamento.')
    } finally {
      setLoading(false)
    }
  }, [filtroCliente])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const arquivosVisiveis = useMemo(() => {
    if (lista === 'lixeira') return lixeira
    if (lista === 'antigos') return antigos
    return maiores
  }, [lista, lixeira, antigos, maiores])

  function toggle(id: string) {
    setSelecionados((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleTodos() {
    if (selecionados.size === arquivosVisiveis.length) {
      setSelecionados(new Set())
      return
    }
    setSelecionados(new Set(arquivosVisiveis.map((a) => a.id)))
  }

  async function apagarSelecionados() {
    if (!selecionados.size) return
    setBusy(true)
    try {
      const res = await fetch('/api/armazenamento/arquivos', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(selecionados) }),
      })
      const json = await res.json()
      if (!res.ok) {
        showToast(json.error || 'Não foi possível apagar.', 'erro')
        return
      }
      showToast(
        lista === 'lixeira'
          ? 'Arquivos enviados à exclusão.'
          : 'Arquivos movidos para a lixeira. O espaço já foi liberado.',
        'ok',
      )
      await carregar()
    } finally {
      setBusy(false)
    }
  }

  async function restaurarSelecionados() {
    if (!selecionados.size) return
    setBusy(true)
    try {
      const res = await fetch('/api/armazenamento/arquivos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'restaurar',
          ids: Array.from(selecionados),
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        showToast(json.error || MSG_ESPACO_CHEIO, 'erro')
        return
      }
      showToast('Arquivos restaurados.', 'ok')
      await carregar()
    } finally {
      setBusy(false)
    }
  }

  async function apagarDefinitivoSelecionados() {
    if (!selecionados.size) return
    if (
      !window.confirm(
        'Apagar de vez? Não dá para recuperar depois.',
      )
    ) {
      return
    }
    setBusy(true)
    try {
      const res = await fetch('/api/armazenamento/arquivos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'apagar_definitivo',
          ids: Array.from(selecionados),
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        showToast(json.error || 'Falha ao apagar.', 'erro')
        return
      }
      showToast('Arquivos apagados definitivamente.', 'ok')
      await carregar()
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 gap-2" style={{ color: muted }}>
        <Loader2 className="animate-spin" size={18} />
        Carregando armazenamento…
      </div>
    )
  }

  const nivel = uso
    ? nivelAvisoEspaco(uso.bytes_usados, uso.limite_bytes)
    : 'ok'

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2 m-0" style={{ color: title }}>
            <HardDrive size={18} color="#D4AF37" />
            Armazenamento
          </h2>
          <p className="text-sm mt-1 mb-0" style={{ color: muted }}>
            Espaço dos seus arquivos (PDF, imagens e documentos). Plano{' '}
            {uso?.planNome || '—'}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void carregar()}
          className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg"
          style={{ border, color: muted, background: cardBg }}
        >
          <RefreshCw size={13} />
          Atualizar
        </button>
      </div>

      {aviso && (
        <p className="text-sm m-0" style={{ color: '#b91c1c' }}>
          {aviso}
        </p>
      )}

      {uso && (
        <AvisoEspaco
          nivel={nivel}
          usado={uso.bytes_usados}
          limite={uso.limite_bytes}
          isLight={isLight}
          bloqueio={uso.cheio}
        />
      )}

      {uso && (
        <div className="rounded-xl p-4" style={{ background: cardBg, border }}>
          <div className="flex items-end justify-between gap-2 mb-2">
            <div>
              <p className="text-xs m-0 mb-1" style={{ color: muted }}>
                Uso
              </p>
              <p className="text-xl font-semibold m-0" style={{ color: title }}>
                {uso.usadoLabel}{' '}
                <span className="text-sm font-normal" style={{ color: muted }}>
                  de {uso.limiteLabel}
                </span>
              </p>
            </div>
            <span className="text-sm" style={{ color: muted }}>
              {uso.pct.toLocaleString('pt-BR')}%
            </span>
          </div>
          <div
            className="h-2.5 rounded-full overflow-hidden"
            style={{ background: isLight ? '#eee' : 'rgba(255,255,255,0.08)' }}
          >
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, uso.pct)}%`,
                background:
                  uso.cheio
                    ? '#b91c1c'
                    : uso.aviso95
                      ? '#d97706'
                      : '#D4AF37',
              }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
            {(
              [
                ['PDF', uso.detalhe.pdf],
                ['Imagens', uso.detalhe.imagens],
                ['Documentos gerados', uso.detalhe.documentos],
                ['Outros', uso.detalhe.outros],
              ] as const
            ).map(([label, d]) => (
              <div key={label}>
                <p className="text-xs m-0 mb-0.5" style={{ color: muted }}>
                  {label}
                </p>
                <p className="text-sm font-medium m-0" style={{ color: title }}>
                  {d.label}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-4">
            <Link
              href={HREF_COMPRAR_ESPACO}
              className="text-xs font-medium"
              style={{ color: '#D4AF37' }}
            >
              Comprar mais espaço →
            </Link>
          </div>
        </div>
      )}

      {memoria && (
        <div className="rounded-xl p-4" style={{ background: cardBg, border }}>
          <p className="text-sm font-medium m-0 mb-1" style={{ color: title }}>
            Memória da IA
          </p>
          <p className="text-sm m-0" style={{ color: muted }}>
            {memoria.limite == null
              ? `${memoria.usados} itens guardados (sem teto neste plano).`
              : `${memoria.usados} de ${memoria.limite} itens.`}
          </p>
          {memoria.cheia && (
            <div className="mt-2">
              <AvisoEspaco
                nivel="cheio"
                usado={memoria.usados}
                limite={memoria.limite || memoria.usados}
                isLight={isLight}
                bloqueio
              />
            </div>
          )}
          {!memoria.cheia && (memoria.aviso80 || memoria.aviso95) && (
            <p className="text-xs mt-2 mb-0" style={{ color: muted }}>
              A memória está quase cheia. Apague itens antigos na aba IA.
            </p>
          )}
          <Link
            href="/configuracoes?tab=ia"
            className="inline-block text-xs mt-2"
            style={{ color: '#D4AF37' }}
          >
            Gerenciar memória da IA →
          </Link>
        </div>
      )}

      <div className="flex flex-wrap gap-2 items-center">
        {(
          [
            ['maiores', 'Maiores'],
            ['antigos', 'Mais antigos'],
            ['lixeira', 'Lixeira (30 dias)'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setLista(id)
              setSelecionados(new Set())
            }}
            className="text-xs px-3 py-1.5 rounded-lg"
            style={{
              border,
              background: lista === id ? 'rgba(212,175,55,0.18)' : cardBg,
              color: lista === id ? '#D4AF37' : muted,
            }}
          >
            {label}
          </button>
        ))}
        <input
          type="text"
          placeholder="Filtrar por ID do cliente"
          value={filtroCliente}
          onChange={(e) => setFiltroCliente(e.target.value)}
          className="input-glass text-xs px-3 py-1.5 rounded-lg min-w-[180px] flex-1"
        />
      </div>

      {lista === 'lixeira' && (
        <p className="text-xs m-0" style={{ color: muted }}>
          Ao apagar, o espaço é liberado na hora. Dá para restaurar em até 30
          dias se ainda houver espaço. Depois disso, apagamos de vez.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={toggleTodos}
          className="text-xs px-3 py-1.5 rounded-lg"
          style={{ border, color: muted, background: cardBg }}
        >
          {selecionados.size === arquivosVisiveis.length && arquivosVisiveis.length
            ? 'Limpar seleção'
            : 'Selecionar todos'}
        </button>
        {lista !== 'lixeira' && (
          <button
            type="button"
            disabled={!selecionados.size || busy}
            onClick={() => void apagarSelecionados()}
            className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg disabled:opacity-40"
            style={{
              border: '1px solid rgba(185,28,28,0.35)',
              color: '#b91c1c',
              background: cardBg,
            }}
          >
            <Trash2 size={13} />
            Apagar ({selecionados.size})
          </button>
        )}
        {lista === 'lixeira' && (
          <>
            <button
              type="button"
              disabled={!selecionados.size || busy}
              onClick={() => void restaurarSelecionados()}
              className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg disabled:opacity-40"
              style={{ border, color: '#D4AF37', background: cardBg }}
            >
              <RotateCcw size={13} />
              Restaurar
            </button>
            <button
              type="button"
              disabled={!selecionados.size || busy}
              onClick={() => void apagarDefinitivoSelecionados()}
              className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg disabled:opacity-40"
              style={{
                border: '1px solid rgba(185,28,28,0.35)',
                color: '#b91c1c',
                background: cardBg,
              }}
            >
              <Trash2 size={13} />
              Apagar de vez
            </button>
          </>
        )}
      </div>

      <div className="space-y-2">
        {arquivosVisiveis.length === 0 && (
          <p className="text-sm py-6 text-center m-0" style={{ color: muted }}>
            Nenhum arquivo nesta lista.
          </p>
        )}
        {arquivosVisiveis.map((a) => (
          <label
            key={a.id}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 cursor-pointer"
            style={{ background: cardBg, border }}
          >
            <input
              type="checkbox"
              checked={selecionados.has(a.id)}
              onChange={() => toggle(a.id)}
            />
            <div className="min-w-0 flex-1">
              <p
                className="text-sm font-medium m-0 truncate"
                style={{ color: title }}
              >
                {a.nome}
              </p>
              <p className="text-xs m-0 truncate" style={{ color: muted }}>
                {rotuloTipoArquivo(a.tipo)} · {formatarBytes(a.size_bytes)} ·{' '}
                {new Date(a.created_at).toLocaleDateString('pt-BR')}
                {a.client_id ? ` · cliente ${a.client_id.slice(0, 8)}…` : ''}
              </p>
            </div>
          </label>
        ))}
      </div>
    </div>
  )
}
