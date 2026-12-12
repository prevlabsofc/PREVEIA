'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowLeft,
  BookTemplate,
  FileText,
  Folder,
  Loader2,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react'
import { useEscapeKey } from '@/lib/use-escape-key'
import type { ConversaItem, PatchConversa } from './HistoricoConversas'
import type { ClienteRef } from './ConversaContextMenu'
import { ConversaContextMenu } from './ConversaContextMenu'
import { textoBuscaMensagens } from '@/lib/ia/titulo-conversa'

const OURO = '#D4AF37'
const RECENTES_LIMITE = 12

type Props = {
  open: boolean
  onClose: () => void
  isLight: boolean
  conversas: ConversaItem[]
  clientes: ClienteRef[]
  activeId: string | null
  loading: boolean
  userName?: string | null
  onSelecionar: (id: string) => void
  onNovaConversa: () => void
  onExcluir: (id: string) => void
  onAtualizar: (id: string, patch: PatchConversa) => void
}

export function IaMobileDrawer({
  open,
  onClose,
  isLight,
  conversas,
  clientes,
  activeId,
  loading,
  userName,
  onSelecionar,
  onNovaConversa,
  onExcluir,
  onAtualizar,
}: Props) {
  const reduce = useReducedMotion()
  const [buscaAberta, setBuscaAberta] = useState(false)
  const [busca, setBusca] = useState('')
  const [verTudo, setVerTudo] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null)

  useEscapeKey(open, onClose)

  useEffect(() => {
    if (!open) {
      setBuscaAberta(false)
      setBusca('')
      setVerTudo(false)
      setMenu(null)
      return
    }
    document.body.classList.add('marple-drawer-open')
    return () => document.body.classList.remove('marple-drawer-open')
  }, [open])

  const pastas = useMemo(() => {
    const set = new Set<string>()
    conversas.forEach((c) => {
      const p = c.pasta?.trim()
      if (p) set.add(p)
    })
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [conversas])

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    if (!termo) return conversas
    return conversas.filter((c) => {
      if ((c.title || '').toLowerCase().includes(termo)) return true
      return textoBuscaMensagens(c.messages).includes(termo)
    })
  }, [conversas, busca])

  const recentes = verTudo || busca.trim() ? filtradas : filtradas.slice(0, RECENTES_LIMITE)
  const conversaDoMenu = menu ? conversas.find((c) => c.id === menu.id) : undefined

  const bg = isLight ? '#FBF7EE' : '#0F1115'
  const text = isLight ? '#18213A' : '#F5F0E6'
  const muted = isLight ? '#6B6457' : '#9CA3AF'
  const soft = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)'
  const activeBg = isLight ? 'rgba(217,162,27,0.14)' : 'rgba(217,162,27,0.16)'
  const initials = (userName || 'M')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'M'

  const atalhos = [
    { href: '/agentes', label: 'Petições', icon: FileText },
    { href: '/modelos', label: 'Modelos', icon: BookTemplate },
    { href: '/clientes', label: 'Clientes', icon: Users },
    { href: '/documentos', label: 'Documentos', icon: Folder },
  ] as const

  function selecionar(id: string) {
    onSelecionar(id)
    onClose()
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label="Fechar histórico"
            className="md:hidden fixed inset-0 z-[70]"
            style={{ background: 'rgba(0,0,0,0.45)' }}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2, ease: 'easeInOut' }}
            onClick={onClose}
          />
          <motion.aside
            className="md:hidden fixed top-0 bottom-0 left-0 z-[71] flex flex-col"
            style={{
              width: 'min(85vw, 360px)',
              background: bg,
              paddingTop: 'env(safe-area-inset-top, 0px)',
              paddingBottom: 'env(safe-area-inset-bottom, 0px)',
              boxShadow: '8px 0 40px rgba(0,0,0,0.35)',
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Histórico de conversas"
            initial={reduce ? false : { x: '-100%' }}
            animate={{ x: 0 }}
            exit={reduce ? undefined : { x: '-100%' }}
            transition={{ duration: reduce ? 0 : 0.2, ease: 'easeInOut' }}
            drag={reduce ? false : 'x'}
            dragConstraints={{ left: -320, right: 0 }}
            dragElastic={0.08}
            onDragEnd={(_, info) => {
              if (info.offset.x < -80 || info.velocity.x < -400) onClose()
            }}
          >
            <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
              <Link
                href="/dashboard"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium"
                style={{ color: muted }}
              >
                <ArrowLeft size={16} />
                Voltar ao Marple
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full flex items-center justify-center md:hidden"
                style={{ background: soft, color: muted }}
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 pb-3">
              <div className="text-xl font-black tracking-tight" style={{ color: text }}>
                <span className="text-gradient-gold">Mar</span>
                <span>ple</span>
              </div>
              <button
                type="button"
                aria-label="Buscar conversas"
                onClick={() => setBuscaAberta((v) => !v)}
                className="w-10 h-10 rounded-full flex items-center justify-center"
                style={{
                  background: buscaAberta ? activeBg : soft,
                  color: buscaAberta ? OURO : muted,
                }}
              >
                <Search size={18} />
              </button>
            </div>

            {buscaAberta && (
              <div className="px-4 pb-3">
                <div
                  className="flex items-center gap-2 px-3 py-2.5 rounded-2xl"
                  style={{ background: soft, border: `1px solid ${isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)'}` }}
                >
                  <Search size={15} style={{ color: muted }} />
                  <input
                    autoFocus
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar no histórico…"
                    className="flex-1 min-w-0 bg-transparent outline-none text-[16px]"
                    style={{ color: text }}
                    aria-label="Buscar no histórico"
                  />
                  {busca && (
                    <button type="button" aria-label="Limpar" onClick={() => setBusca('')} style={{ color: muted }}>
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="px-3 pb-3 grid grid-cols-4 gap-1.5">
              {atalhos.map((a) => {
                const Icon = a.icon
                return (
                  <Link
                    key={a.href}
                    href={a.href}
                    onClick={onClose}
                    className="flex flex-col items-center gap-1.5 py-2.5 px-1 rounded-2xl"
                    style={{ background: soft }}
                  >
                    <Icon size={18} style={{ color: OURO }} />
                    <span className="text-[10px] font-medium text-center leading-tight" style={{ color: muted }}>
                      {a.label}
                    </span>
                  </Link>
                )
              })}
            </div>

            <div className="mx-4 mb-2" style={{ borderTop: `1px solid ${isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)'}` }} />

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 pb-2">
              <div className="px-2 pb-1.5 text-[10px] font-bold tracking-widest" style={{ color: muted }}>
                RECENTES
              </div>
              {loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 size={18} className="animate-spin" color={OURO} />
                </div>
              ) : recentes.length === 0 ? (
                <p className="text-center text-xs py-8" style={{ color: muted }}>
                  {busca.trim() ? 'Nenhum resultado' : 'Nenhuma conversa ainda'}
                </p>
              ) : (
                <div className="space-y-0.5">
                  {recentes.map((c) => {
                    const ativa = c.id === activeId
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => selecionar(c.id)}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          setMenu({ x: e.clientX, y: e.clientY, id: c.id })
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-xl text-[13px] leading-snug truncate transition-colors"
                        style={{
                          background: ativa ? activeBg : 'transparent',
                          color: ativa ? text : muted,
                          fontWeight: ativa ? 600 : 450,
                        }}
                      >
                        {c.title || 'Nova conversa'}
                      </button>
                    )
                  })}
                </div>
              )}

              {!busca.trim() && filtradas.length > RECENTES_LIMITE && !verTudo && (
                <button
                  type="button"
                  onClick={() => setVerTudo(true)}
                  className="w-full text-left px-3 py-2.5 text-[13px] font-medium"
                  style={{ color: OURO }}
                >
                  Ver tudo…
                </button>
              )}

              {pastas.length > 0 && (
                <div className="mt-4">
                  <div className="px-2 pb-1.5 text-[10px] font-bold tracking-widest" style={{ color: muted }}>
                    PASTAS
                  </div>
                  <div className="space-y-0.5">
                    {pastas.map((p) => {
                      const qtd = conversas.filter((c) => c.pasta?.trim() === p).length
                      return (
                        <div
                          key={p}
                          className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
                          style={{ color: muted }}
                        >
                          <Folder size={14} style={{ color: OURO }} />
                          <span className="flex-1 min-w-0 truncate text-[13px]">{p}</span>
                          <span className="text-[11px]">{qtd}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            <div
              className="flex items-center gap-3 px-4 pt-3 pb-3"
              style={{ borderTop: `1px solid ${isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)'}` }}
            >
              <button
                type="button"
                onClick={() => {
                  onNovaConversa()
                  onClose()
                }}
                className="flex-1 flex items-center justify-center gap-2 h-11 rounded-full text-sm font-bold"
                style={{
                  background: 'var(--form-btn-primary-bg, #D9A21B)',
                  color: 'var(--form-btn-primary-text, #18213A)',
                  boxShadow: '0 4px 16px rgba(217,162,27,0.35)',
                }}
              >
                <Plus size={16} />
                Nova conversa
              </button>
              <Link
                href="/configuracoes"
                onClick={onClose}
                aria-label="Perfil e configurações"
                className="w-11 h-11 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                style={{
                  background: 'linear-gradient(135deg, #D4AF37, #B8941F)',
                  color: '#18213A',
                }}
              >
                {initials}
              </Link>
            </div>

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
                onRenomear={() => {
                  const novo = window.prompt('Novo título', conversaDoMenu.title || '')
                  if (novo?.trim()) {
                    onAtualizar(menu.id, { title: novo.trim(), title_locked: true })
                  }
                  setMenu(null)
                }}
                onTogglePin={() => {
                  const next = !conversaDoMenu.pinned
                  onAtualizar(menu.id, {
                    pinned: next,
                    pinned_at: next ? new Date().toISOString() : null,
                  })
                  setMenu(null)
                }}
                onMoverPasta={(pasta) => {
                  onAtualizar(menu.id, { pasta })
                  setMenu(null)
                }}
                onCriarPasta={() => undefined}
                onAnexarCaso={(client_id) => {
                  onAtualizar(menu.id, { client_id })
                  setMenu(null)
                }}
                onExcluir={() => {
                  onExcluir(menu.id)
                  setMenu(null)
                }}
                onClose={() => setMenu(null)}
              />
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}
