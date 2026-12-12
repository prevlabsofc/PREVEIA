'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Loader2, MessageSquare, MoreHorizontal, Folder, FolderPlus, FileText, Search,
  ListFilter, Pencil, X, Check, Pin, MessageCircle, PanelLeftClose,
} from 'lucide-react'
import { ConversaContextMenu, type ClienteRef } from './ConversaContextMenu'
import { ScrollFade } from '@/components/ScrollFade'
import {
  ORDEM_GRUPO_DATA,
  LABEL_GRUPO_DATA,
  chaveGrupoData,
  textoBuscaMensagens,
  type ConversationType,
  type GrupoDataKey,
} from '@/lib/ia/titulo-conversa'
import type { IaMessage } from '@/lib/ia-message'

export interface ConversaItem {
  id: string
  title: string
  updated_at: string
  pasta?: string | null
  client_id?: string | null
  messages?: IaMessage[]
  title_locked?: boolean | null
  pinned?: boolean | null
  pinned_at?: string | null
  conversation_type?: ConversationType | null
  document_generated?: boolean | null
}

export interface PatchConversa {
  pasta?: string | null
  client_id?: string | null
  title?: string
  title_locked?: boolean
  pinned?: boolean
  pinned_at?: string | null
  conversation_type?: ConversationType | null
  document_generated?: boolean
}

interface Props {
  conversas: ConversaItem[]
  clientes: ClienteRef[]
  activeId: string | null
  loading: boolean
  isLight: boolean
  onSelecionar: (id: string) => void
  onExcluir: (id: string) => void
  onAtualizar: (id: string, patch: PatchConversa) => void
  onRenomearPasta: (antiga: string, nova: string) => void
  /** Recolhe o painel de histórico (desktop). */
  onRecolher?: () => void
  /** Incrementa para focar o campo de busca (ex.: ao expandir via ícone Buscar). */
  focarBuscaTick?: number
}

const SEM_PASTA = '__sem_pasta__'
const STORAGE_KEY = 'marple:ia:pastas'
const OURO = '#D4AF37'
const LARGURA_MENU = 244

function IconeTipo({ type, ativa }: { type?: ConversationType | null; ativa: boolean }) {
  const cor = ativa ? OURO : '#666'
  if (type === 'peticao') return <FileText size={13} color={cor} className="flex-shrink-0" aria-hidden />
  if (type === 'busca') return <Search size={13} color={cor} className="flex-shrink-0" aria-hidden />
  if (type === 'duvida') return <MessageCircle size={13} color={cor} className="flex-shrink-0" aria-hidden />
  return <MessageSquare size={13} color={cor} className="flex-shrink-0" aria-hidden />
}

export function HistoricoConversas({
  conversas, clientes, activeId, loading, isLight,
  onSelecionar, onExcluir, onAtualizar, onRenomearPasta,
  onRecolher,
  focarBuscaTick = 0,
}: Props) {
  const [pastasCustom, setPastasCustom] = useState<string[]>([])
  const [storageCarregado, setStorageCarregado] = useState(false)
  const [filtroPasta, setFiltroPasta] = useState<string | null>(null)
  const [filtroAberto, setFiltroAberto] = useState(false)
  const [criandoPasta, setCriandoPasta] = useState(false)
  const [nomeNovaPasta, setNomeNovaPasta] = useState('')
  const [busca, setBusca] = useState('')
  const [renomeandoId, setRenomeandoId] = useState<string | null>(null)
  const [tituloEditado, setTituloEditado] = useState('')
  const [renomeandoPasta, setRenomeandoPasta] = useState<string | null>(null)
  const [nomePastaEditado, setNomePastaEditado] = useState('')
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null)
  const renameInputRef = useRef<HTMLInputElement>(null)
  const buscaInputRef = useRef<HTMLInputElement>(null)

  const timerPressao = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pressaoLonga = useRef(false)

  useEffect(() => {
    try {
      const bruto = localStorage.getItem(STORAGE_KEY)
      if (bruto) {
        const arr = JSON.parse(bruto)
        if (Array.isArray(arr)) setPastasCustom(arr.filter((p: unknown) => typeof p === 'string' && p.trim()))
      }
    } catch { /* localStorage indisponível */ }
    setStorageCarregado(true)
  }, [])

  useEffect(() => {
    if (!storageCarregado) return
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(pastasCustom)) } catch { /* ignora */ }
  }, [pastasCustom, storageCarregado])

  useEffect(() => () => { if (timerPressao.current) clearTimeout(timerPressao.current) }, [])

  useEffect(() => {
    if (renomeandoId) {
      requestAnimationFrame(() => {
        renameInputRef.current?.focus()
        renameInputRef.current?.select()
      })
    }
  }, [renomeandoId])

  useEffect(() => {
    if (!focarBuscaTick) return
    requestAnimationFrame(() => buscaInputRef.current?.focus())
  }, [focarBuscaTick])

  const pastas = useMemo(() => {
    const set = new Set<string>()
    conversas.forEach(c => { const p = c.pasta?.trim(); if (p) set.add(p) })
    pastasCustom.forEach(p => { if (p.trim()) set.add(p.trim()) })
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [conversas, pastasCustom])

  const clientePorId = useMemo(() => new Map(clientes.map(c => [c.id, c])), [clientes])

  const filtradas = useMemo(() => {
    let list = conversas
    if (filtroPasta === SEM_PASTA) list = list.filter(c => !c.pasta?.trim())
    else if (filtroPasta) list = list.filter(c => c.pasta?.trim() === filtroPasta)

    const termo = busca.trim().toLowerCase()
    if (termo) {
      list = list.filter(c => {
        if ((c.title || '').toLowerCase().includes(termo)) return true
        return textoBuscaMensagens(c.messages).includes(termo)
      })
    }
    return list
  }, [conversas, filtroPasta, busca])

  const fixadas = useMemo(
    () =>
      filtradas
        .filter(c => c.pinned)
        .sort((a, b) => {
          const pa = a.pinned_at ? new Date(a.pinned_at).getTime() : 0
          const pb = b.pinned_at ? new Date(b.pinned_at).getTime() : 0
          return pb - pa || new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        }),
    [filtradas],
  )

  const gruposData = useMemo(() => {
    const naoFixadas = filtradas.filter(c => !c.pinned)
    const buckets: Record<GrupoDataKey, ConversaItem[]> = {
      hoje: [],
      ontem: [],
      '7dias': [],
      antigas: [],
    }
    for (const c of naoFixadas) {
      buckets[chaveGrupoData(c.updated_at)].push(c)
    }
    for (const k of ORDEM_GRUPO_DATA) {
      buckets[k].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    }
    return ORDEM_GRUPO_DATA
      .map(chave => ({ chave, nome: LABEL_GRUPO_DATA[chave], itens: buckets[chave] }))
      .filter(g => g.itens.length > 0)
  }, [filtradas])

  const conversaDoMenu = menu ? conversas.find(c => c.id === menu.id) : undefined

  const fecharMenu = useCallback(() => setMenu(null), [])

  const abrirMenuEm = useCallback((x: number, y: number, id: string) => setMenu({ x, y, id }), [])

  function abrirMenuBotao(e: React.MouseEvent, id: string) {
    e.stopPropagation()
    e.preventDefault()
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    abrirMenuEm(r.right - LARGURA_MENU, r.bottom + 6, id)
  }

  function abrirMenuContexto(e: React.MouseEvent, id: string) {
    e.preventDefault()
    e.stopPropagation()
    abrirMenuEm(e.clientX, e.clientY, id)
  }

  function iniciarPressao(e: React.TouchEvent, id: string) {
    const toque = e.touches[0]
    if (!toque) return
    const { clientX, clientY } = toque
    pressaoLonga.current = false
    timerPressao.current = setTimeout(() => {
      pressaoLonga.current = true
      abrirMenuEm(clientX, clientY, id)
    }, 500)
  }

  function cancelarPressao() {
    if (timerPressao.current) {
      clearTimeout(timerPressao.current)
      timerPressao.current = null
    }
  }

  function selecionar(id: string) {
    if (pressaoLonga.current) {
      pressaoLonga.current = false
      return
    }
    if (renomeandoId) return
    onSelecionar(id)
  }

  function iniciarRename(id: string, tituloAtual: string) {
    setRenomeandoId(id)
    setTituloEditado(tituloAtual)
    setMenu(null)
  }

  function salvarRename() {
    const id = renomeandoId
    if (!id) return
    const novo = tituloEditado.trim()
    if (novo) {
      onAtualizar(id, { title: novo, title_locked: true })
    }
    setRenomeandoId(null)
    setTituloEditado('')
  }

  function cancelarRename() {
    setRenomeandoId(null)
    setTituloEditado('')
  }

  function togglePin(id: string, pinnedAtual?: boolean | null) {
    const next = !pinnedAtual
    onAtualizar(id, {
      pinned: next,
      pinned_at: next ? new Date().toISOString() : null,
    })
  }

  function criarPasta() {
    const nome = nomeNovaPasta.trim()
    if (!nome) return
    setPastasCustom(prev => (prev.includes(nome) ? prev : [...prev, nome]))
    setNomeNovaPasta('')
    setCriandoPasta(false)
  }

  function registrarPasta(nome: string) {
    const limpo = nome.trim()
    if (!limpo) return
    setPastasCustom(prev => (prev.includes(limpo) ? prev : [...prev, limpo]))
  }

  function aplicarRenomePasta() {
    const antiga = renomeandoPasta
    const nova = nomePastaEditado.trim()
    if (antiga && nova && nova !== antiga) {
      onRenomearPasta(antiga, nova)
      setPastasCustom(prev => {
        const restantes = prev.filter(p => p !== antiga)
        return restantes.includes(nova) ? restantes : [...restantes, nova]
      })
      if (filtroPasta === antiga) setFiltroPasta(nova)
    }
    setRenomeandoPasta(null)
    setNomePastaEditado('')
  }

  const corTitulo = isLight ? '#1E1E1E' : '#fff'
  const corSuave = isLight ? '#888' : '#666'
  const rotuloFiltro = filtroPasta === null ? 'Todas' : filtroPasta === SEM_PASTA ? 'Sem pasta' : filtroPasta

  function linhaConversa(c: ConversaItem) {
    const ativa = activeId === c.id
    const cliente = c.client_id ? clientePorId.get(c.client_id) : undefined
    const editando = renomeandoId === c.id
    return (
      <div
        key={c.id}
        onClick={() => selecionar(c.id)}
        onDoubleClick={e => {
          e.stopPropagation()
          iniciarRename(c.id, c.title)
        }}
        onContextMenu={e => abrirMenuContexto(e, c.id)}
        onTouchStart={e => iniciarPressao(e, c.id)}
        onTouchEnd={cancelarPressao}
        onTouchMove={cancelarPressao}
        onTouchCancel={cancelarPressao}
        className="flex items-start gap-2 p-2.5 rounded-lg cursor-pointer transition-all duration-200 group hover:bg-[rgba(212,175,55,0.05)] hover:border-[rgba(212,175,55,0.25)]"
        style={{
          background: ativa ? 'rgba(212,175,55,0.12)' : 'transparent',
          border: ativa ? '1px solid rgba(212,175,55,0.25)' : '1px solid transparent',
          WebkitTouchCallout: 'none',
        }}
      >
        <div className="pt-0.5 flex-shrink-0 relative">
          <IconeTipo type={c.conversation_type} ativa={ativa} />
          {c.pinned && (
            <Pin size={8} color={OURO} className="absolute -top-1 -right-1" fill={OURO} aria-hidden />
          )}
        </div>
        <div className="flex-1 min-w-0">
          {editando ? (
            <input
              ref={renameInputRef}
              value={tituloEditado}
              onChange={e => setTituloEditado(e.target.value)}
              onClick={e => e.stopPropagation()}
              onBlur={salvarRename}
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); salvarRename() }
                if (e.key === 'Escape') { e.preventDefault(); cancelarRename() }
              }}
              className="w-full bg-transparent text-xs outline-none rounded px-0.5"
              style={{ color: corTitulo, borderBottom: `1px solid ${OURO}` }}
              spellCheck={true}
              aria-label="Renomear conversa"
            />
          ) : (
            <div
              className="text-xs line-clamp-2 break-words"
              style={{ color: ativa ? corTitulo : '#999' }}
              title={c.title}
            >
              {c.title}
            </div>
          )}
          <div className="flex items-center gap-1.5 min-w-0 mt-0.5 flex-wrap">
            <span className="text-[9px] text-gray-600 flex-shrink-0">
              {new Date(c.updated_at).toLocaleDateString('pt-BR')}
            </span>
            {c.document_generated && c.conversation_type === 'peticao' && (
              <span
                className="text-[8px] font-bold tracking-wide px-1 py-px rounded flex-shrink-0"
                style={{
                  color: OURO,
                  background: 'rgba(212,175,55,0.12)',
                  border: '1px solid rgba(212,175,55,0.28)',
                }}
              >
                Gerada
              </span>
            )}
            {c.pasta?.trim() && (
              <span className="flex items-center gap-0.5 min-w-0" style={{ color: corSuave }} title={c.pasta}>
                <Folder size={8} className="flex-shrink-0"/>
                <span className="text-[9px] truncate">{c.pasta}</span>
              </span>
            )}
            {cliente && (
              <span className="flex items-center gap-0.5 min-w-0" style={{ color: OURO }} title={`Caso: ${cliente.name}`}>
                <span className="text-[9px] truncate">{cliente.name}</span>
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          aria-label="Mais opções"
          onClick={e => abrirMenuBotao(e, c.id)}
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity flex-shrink-0 mt-0.5"
          style={{ color: menu?.id === c.id ? OURO : '#888' }}
        >
          <MoreHorizontal size={14}/>
        </button>
      </div>
    )
  }

  function cabecalhoGrupo(nome: string) {
    return (
      <div className="px-1 pt-2 pb-1 text-[10px] font-bold tracking-widest" style={{ color: '#555' }}>
        {nome.toUpperCase()}
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col min-h-0 h-full">
      <div className="flex items-center justify-between mb-2 px-1 gap-1 flex-shrink-0">
        <div className="text-[10px] font-bold tracking-widest truncate" style={{ color: '#555' }}>HISTÓRICO SALVO</div>
        <div className="flex items-center gap-0.5 flex-shrink-0">
          <button
            type="button"
            aria-label="Nova pasta"
            title="Nova pasta"
            onClick={() => { setCriandoPasta(v => !v); setFiltroAberto(false) }}
            className="p-1 rounded-md transition-colors hover:bg-[rgba(212,175,55,0.1)]"
            style={{ color: criandoPasta ? OURO : '#777' }}
          >
            <FolderPlus size={13}/>
          </button>
          <button
            type="button"
            aria-label="Filtrar por pasta"
            title={`Filtro: ${rotuloFiltro}`}
            onClick={() => { setFiltroAberto(v => !v); setCriandoPasta(false) }}
            className="p-1 rounded-md transition-colors hover:bg-[rgba(212,175,55,0.1)]"
            style={{ color: filtroPasta !== null || filtroAberto ? OURO : '#777' }}
          >
            <ListFilter size={13}/>
          </button>
          {onRecolher && (
            <button
              type="button"
              aria-label="Recolher histórico"
              title="Recolher"
              onClick={onRecolher}
              className="p-1 rounded-md transition-colors hover:bg-[rgba(212,175,55,0.1)]"
              style={{ color: '#777' }}
            >
              <PanelLeftClose size={13} />
            </button>
          )}
        </div>
      </div>

      <div
        className="flex items-center gap-1.5 mb-2 px-2 py-1.5 rounded-lg flex-shrink-0"
        style={{
          background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(212,175,55,0.15)',
        }}
      >
        <Search size={12} color={corSuave} className="flex-shrink-0"/>
        <input
          ref={buscaInputRef}
          value={busca}
          onChange={e => setBusca(e.target.value)}
          placeholder="Buscar no histórico…"
          className="flex-1 min-w-0 bg-transparent text-[11px] outline-none"
          style={{ color: isLight ? '#1E1E1E' : '#ddd' }}
          spellCheck={true}
          aria-label="Buscar no histórico"
        />
        {busca && (
          <button type="button" aria-label="Limpar busca" onClick={() => setBusca('')} style={{ color: corSuave }}>
            <X size={11}/>
          </button>
        )}
      </div>

      {criandoPasta && (
        <div
          className="flex items-center gap-1.5 mb-2 px-2 py-1.5 rounded-lg flex-shrink-0"
          style={{ background: 'rgba(212,175,55,0.06)', border: '1px solid rgba(212,175,55,0.2)' }}
        >
          <Folder size={12} color={OURO} className="flex-shrink-0"/>
          <input
            autoFocus
            value={nomeNovaPasta}
            onChange={e => setNomeNovaPasta(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') criarPasta()
              if (e.key === 'Escape') { setCriandoPasta(false); setNomeNovaPasta('') }
            }}
            placeholder="Ex.: Petições em Andamento"
            className="flex-1 min-w-0 bg-transparent text-[11px] outline-none"
            style={{ color: isLight ? '#1E1E1E' : '#ddd' }} spellCheck={true} />
          <button type="button" onClick={criarPasta} aria-label="Criar pasta" className="flex-shrink-0" style={{ color: OURO }}>
            <Check size={13}/>
          </button>
        </div>
      )}

      {filtroAberto && (
        <ScrollFade
          className="p-1 max-h-40 scroll-area-sm"
          wrapperClassName="mb-2 flex-shrink-0"
          wrapperStyle={{ background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.03)', border: '1px solid rgba(212,175,55,0.15)' }}
          radius={8}
          fadeSize={22}
          chevron={false}
        >
          {[{ valor: null as string | null, rotulo: 'Todas' }, ...pastas.map(p => ({ valor: p, rotulo: p })), { valor: SEM_PASTA as string | null, rotulo: 'Sem pasta' }].map(op => (
            <button
              key={op.valor ?? 'todas'}
              type="button"
              onClick={() => { setFiltroPasta(op.valor); setFiltroAberto(false) }}
              className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-md text-[11px] text-left transition-colors hover:bg-[rgba(212,175,55,0.08)]"
              style={{ color: filtroPasta === op.valor ? OURO : (isLight ? '#666' : '#999') }}
            >
              <span className="flex-1 min-w-0 truncate">{op.rotulo}</span>
              {op.valor && op.valor !== SEM_PASTA && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label="Renomear pasta"
                  onClick={e => {
                    e.stopPropagation()
                    setRenomeandoPasta(op.valor)
                    setNomePastaEditado(op.rotulo)
                    setFiltroAberto(false)
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.stopPropagation()
                      setRenomeandoPasta(op.valor)
                      setNomePastaEditado(op.rotulo)
                      setFiltroAberto(false)
                    }
                  }}
                  className="p-0.5"
                  style={{ color: '#888' }}
                >
                  <Pencil size={10}/>
                </span>
              )}
              {filtroPasta === op.valor && <Check size={11} className="flex-shrink-0"/>}
            </button>
          ))}
        </ScrollFade>
      )}

      {renomeandoPasta && (
        <div
          className="flex items-center gap-1.5 mb-2 px-2 py-1.5 rounded-lg flex-shrink-0"
          style={{ background: 'rgba(212,175,55,0.06)', border: '1px solid rgba(212,175,55,0.2)' }}
        >
          <Folder size={12} color={OURO} className="flex-shrink-0"/>
          <input
            autoFocus
            value={nomePastaEditado}
            onChange={e => setNomePastaEditado(e.target.value)}
            onBlur={aplicarRenomePasta}
            onKeyDown={e => {
              if (e.key === 'Enter') aplicarRenomePasta()
              if (e.key === 'Escape') { setRenomeandoPasta(null); setNomePastaEditado('') }
            }}
            className="flex-1 min-w-0 bg-transparent text-[11px] outline-none"
            style={{ color: OURO }}
            spellCheck={true}
          />
        </div>
      )}

      <ScrollFade
        className="flex-1 min-h-0 pr-0.5 scroll-area-sm"
        wrapperClassName="flex flex-1 flex-col min-h-0 overflow-hidden"
        fadeSize={36}
      >
      {loading ? (
        <div className="flex justify-center py-4"><Loader2 size={16} className="animate-spin" color={OURO}/></div>
      ) : conversas.length === 0 ? (
        <div className="text-center py-8 text-xs text-gray-600">Nenhuma conversa ainda</div>
      ) : filtradas.length === 0 ? (
        <div className="text-center py-8 text-xs text-gray-600">
          {busca.trim() ? 'Nenhum resultado na busca' : 'Nenhuma conversa nesta pasta'}
        </div>
      ) : (
        <div className="space-y-1 pb-2">
          {fixadas.length > 0 && (
            <div>
              {cabecalhoGrupo('Fixadas')}
              <div className="space-y-1">{fixadas.map(linhaConversa)}</div>
            </div>
          )}
          {gruposData.map(grupo => (
            <div key={grupo.chave}>
              {cabecalhoGrupo(grupo.nome)}
              <div className="space-y-1">{grupo.itens.map(linhaConversa)}</div>
            </div>
          ))}
        </div>
      )}
      </ScrollFade>

      {menu && conversaDoMenu && (
        <ConversaContextMenu
          x={menu.x}
          y={menu.y}
          pastaAtual={conversaDoMenu.pasta}
          clientIdAtual={conversaDoMenu.client_id}
          pinned={Boolean(conversaDoMenu.pinned)}
          pastas={pastas}
          clientes={clientes}
          isLight={isLight}
          onRenomear={() => iniciarRename(menu.id, conversaDoMenu.title)}
          onTogglePin={() => togglePin(menu.id, conversaDoMenu.pinned)}
          onMoverPasta={pasta => onAtualizar(menu.id, { pasta })}
          onCriarPasta={registrarPasta}
          onAnexarCaso={client_id => onAtualizar(menu.id, { client_id })}
          onExcluir={() => onExcluir(menu.id)}
          onClose={fecharMenu}
        />
      )}
    </div>
  )
}
