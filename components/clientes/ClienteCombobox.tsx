'use client'

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, GitMerge, Loader2, Plus, Search, User, X } from 'lucide-react'
import { CadastroRapidoClienteModal } from '@/components/clientes/CadastroRapidoClienteModal'
import { MesclarDuplicadosModal } from '@/components/clientes/MesclarDuplicadosModal'
import {
  cidadeUfLabel,
  cpfParcialMeio,
  nomeTitleCase,
  type ClienteComboboxItem,
} from '@/lib/cliente-combobox'
import type { ClienteCpfResumo } from '@/lib/clientes-cpf'
import { fetchJson } from '@/lib/http'
import { createClientComponentClient } from '@/lib/supabase/client'
import { useEscapeKey } from '@/lib/use-escape-key'

const PAGE_SIZE = 50
const DEBOUNCE_MS = 220

export type ClienteComboboxHandle = {
  open: () => void
  focus: () => void
}

export type ClienteComboboxProps = {
  value: string
  onChange: (id: string, cliente: ClienteComboboxItem | null) => void
  /** Mostra opção "Nenhum" no topo (default true). */
  allowNone?: boolean
  noneLabel?: string
  /** Mostra "+ Cadastrar novo cliente" (default true). */
  allowCreate?: boolean
  isLight?: boolean
  className?: string
  style?: CSSProperties
  placeholder?: string
  disabled?: boolean
  /** Lista local (ex.: subset filtrado). Quando definida, não chama a API de listagem. */
  options?: ClienteComboboxItem[]
  /** Restringe a API a estes ids (ainda com busca/paginação no servidor quando possível). */
  restrictIds?: string[]
  id?: string
  'aria-label'?: string
}

function useIsLightProp(isLightProp?: boolean) {
  const [isLight, setIsLight] = useState(false)
  useEffect(() => {
    if (typeof isLightProp === 'boolean') return
    const check = () =>
      setIsLight(document.documentElement.classList.contains('light'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => obs.disconnect()
  }, [isLightProp])
  return typeof isLightProp === 'boolean' ? isLightProp : isLight
}

function useIsMobile() {
  const [mobile, setMobile] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)')
    const apply = () => setMobile(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])
  return mobile
}

async function authHeaders(): Promise<HeadersInit> {
  try {
    const supabase = createClientComponentClient()
    const {
      data: { session },
    } = await supabase.auth.getSession()
    const token = session?.access_token
    return token ? { Authorization: `Bearer ${token}` } : {}
  } catch {
    return {}
  }
}

export const ClienteCombobox = forwardRef<ClienteComboboxHandle, ClienteComboboxProps>(
  function ClienteCombobox(
    {
      value,
      onChange,
      allowNone = true,
      noneLabel = 'Nenhum',
      allowCreate = true,
      isLight: isLightProp,
      className,
      style,
      placeholder = 'Selecionar cliente…',
      disabled,
      options,
      restrictIds,
      id,
      'aria-label': ariaLabel = 'Cliente',
    },
    ref,
  ) {
    const isLight = useIsLightProp(isLightProp)
    const isMobile = useIsMobile()
    const rootRef = useRef<HTMLDivElement>(null)
    const triggerRef = useRef<HTMLButtonElement>(null)
    const searchRef = useRef<HTMLInputElement>(null)
    const listRef = useRef<HTMLDivElement>(null)

    const [open, setOpen] = useState(false)
    const [busca, setBusca] = useState('')
    const [buscaDebounced, setBuscaDebounced] = useState('')
    const [itens, setItens] = useState<ClienteComboboxItem[]>([])
    const [page, setPage] = useState(1)
    const [hasMore, setHasMore] = useState(false)
    const [loading, setLoading] = useState(false)
    const [loadingMore, setLoadingMore] = useState(false)
    const [selected, setSelected] = useState<ClienteComboboxItem | null>(null)
    const [highlight, setHighlight] = useState(0)
    const [cadastroOpen, setCadastroOpen] = useState(false)
    const [mergeClientes, setMergeClientes] = useState<ClienteCpfResumo[] | null>(null)
    const [mounted, setMounted] = useState(false)
    const [dropUp, setDropUp] = useState(false)

    useEffect(() => setMounted(true), [])

    useEffect(() => {
      if (!open || isMobile) {
        setDropUp(false)
        return
      }
      const el = triggerRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const spaceAbove = rect.top
      /* Abre para cima perto do rodapé fixo (ex.: Gerar Petição). */
      setDropUp(spaceBelow < 280 && spaceAbove > spaceBelow)
    }, [open, isMobile])

    const text = isLight ? '#1E1E1E' : '#fff'
    const muted = isLight ? '#5E5E5E' : '#9ca3af'
    const panelBg = isLight ? '#FFFFFF' : 'rgba(24,22,16,0.98)'
    const panelBorder = isLight ? '1px solid #E8E8E8' : '1px solid rgba(212,175,55,0.25)'
    const triggerBg = isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)'
    const triggerBorder = isLight
      ? '1px solid #E0E0E0'
      : '1px solid rgba(212,175,55,0.2)'
    const highlightBg = 'rgba(212,175,55,0.18)'
    const selectedBg = 'rgba(212,175,55,0.12)'

    useImperativeHandle(ref, () => ({
      open: () => setOpen(true),
      focus: () => triggerRef.current?.focus(),
    }))

    useEffect(() => {
      const t = window.setTimeout(() => setBuscaDebounced(busca), DEBOUNCE_MS)
      return () => window.clearTimeout(t)
    }, [busca])

    const fechar = useCallback(() => {
      setOpen(false)
      setBusca('')
      setBuscaDebounced('')
      setHighlight(0)
    }, [])

    useEscapeKey(open && !cadastroOpen && !mergeClientes, fechar)

    // Resolve o valor atual (nome no trigger).
    useEffect(() => {
      let cancelled = false
      async function resolve() {
        if (!value) {
          setSelected(null)
          return
        }
        if (selected?.id === value) return
        if (options) {
          const hit = options.find((o) => o.id === value) || null
          if (!cancelled) setSelected(hit)
          return
        }
        const cached = itens.find((o) => o.id === value)
        if (cached) {
          if (!cancelled) setSelected(cached)
          return
        }
        try {
          const headers = await authHeaders()
          const result = await fetchJson<{ cliente?: ClienteComboboxItem | null }>(
            `/api/clientes/buscar?id=${encodeURIComponent(value)}`,
            { headers, cache: 'no-store', toast: false },
          )
          if (!cancelled && result.ok) {
            setSelected(result.data.cliente || null)
          }
        } catch {
          /* ignore */
        }
      }
      void resolve()
      return () => {
        cancelled = true
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps -- selected/itens só como cache
    }, [value, options])

    const carregar = useCallback(
      async (pageNum: number, append: boolean) => {
        if (options) {
          const q = buscaDebounced.trim()
          const dig = q.replace(/\D/g, '')
          let list = [...options]
          if (q) {
            const { clienteCasaComBusca } = await import('@/lib/cliente-combobox')
            list = list.filter((c) => clienteCasaComBusca(c, q))
          }
          list.sort((a, b) =>
            nomeTitleCase(a.name).localeCompare(nomeTitleCase(b.name), 'pt-BR'),
          )
          const start = (pageNum - 1) * PAGE_SIZE
          const slice = list.slice(start, start + PAGE_SIZE)
          setItens((prev) => (append ? [...prev, ...slice] : slice))
          setHasMore(start + PAGE_SIZE < list.length)
          setPage(pageNum)
          void dig
          return
        }

        if (append) setLoadingMore(true)
        else setLoading(true)
        try {
          const headers = await authHeaders()
          const params = new URLSearchParams()
          params.set('page', String(pageNum))
          params.set('limit', String(PAGE_SIZE))
          if (buscaDebounced.trim()) params.set('q', buscaDebounced.trim())
          if (restrictIds?.length) params.set('ids', restrictIds.join(','))

          const result = await fetchJson<{
            clientes?: ClienteComboboxItem[]
            hasMore?: boolean
          }>(`/api/clientes/buscar?${params}`, {
            headers,
            cache: 'no-store',
            toast: false,
            friendlyError: 'Não foi possível carregar clientes.',
          })
          if (!result.ok) {
            if (!append) setItens([])
            setHasMore(false)
            return
          }
          const next = result.data.clientes || []
          setItens((prev) => (append ? [...prev, ...next] : next))
          setHasMore(Boolean(result.data.hasMore))
          setPage(pageNum)
        } finally {
          setLoading(false)
          setLoadingMore(false)
        }
      },
      [options, buscaDebounced, restrictIds],
    )

    useEffect(() => {
      if (!open) return
      void carregar(1, false)
    }, [open, carregar])

    useEffect(() => {
      if (!open) return
      const t = window.setTimeout(() => searchRef.current?.focus(), 30)
      return () => window.clearTimeout(t)
    }, [open])

    useEffect(() => {
      if (!open || isMobile) return
      function onDoc(e: MouseEvent) {
        if (!rootRef.current?.contains(e.target as Node)) fechar()
      }
      document.addEventListener('mousedown', onDoc)
      return () => document.removeEventListener('mousedown', onDoc)
    }, [open, isMobile, fechar])

    const rows = useMemo(() => {
      const out: Array<
        | { kind: 'none' }
        | { kind: 'cliente'; item: ClienteComboboxItem }
        | { kind: 'create' }
      > = []
      if (allowNone) out.push({ kind: 'none' })
      for (const item of itens) out.push({ kind: 'cliente', item })
      if (allowCreate) out.push({ kind: 'create' })
      return out
    }, [allowNone, allowCreate, itens])

    useEffect(() => {
      setHighlight(0)
    }, [buscaDebounced, open])

    function selecionar(id: string, item: ClienteComboboxItem | null) {
      onChange(id, item)
      setSelected(item)
      fechar()
    }

    function onKeyDownList(e: KeyboardEvent) {
      if (!open) return
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setHighlight((h) => Math.min(h + 1, Math.max(0, rows.length - 1)))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setHighlight((h) => Math.max(h - 1, 0))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        const row = rows[highlight]
        if (!row) return
        if (row.kind === 'none') selecionar('', null)
        else if (row.kind === 'create') setCadastroOpen(true)
        else selecionar(row.item.id, row.item)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        fechar()
      }
    }

    useEffect(() => {
      if (!open || !listRef.current) return
      const el = listRef.current.querySelector(`[data-idx="${highlight}"]`)
      if (el && 'scrollIntoView' in el) {
        ;(el as HTMLElement).scrollIntoView({ block: 'nearest' })
      }
    }, [highlight, open])

    async function abrirMesclar(item: ClienteComboboxItem, e: ReactMouseEvent) {
      e.preventDefault()
      e.stopPropagation()
      const ids = [item.id, ...(item.duplicado_ids || [])]
      const uniq = [...new Set(ids)]
      // Monta resumo mínimo; a API de duplicados já existe, mas usamos o que temos.
      const mapa = new Map<string, ClienteComboboxItem>()
      mapa.set(item.id, item)
      for (const other of itens) {
        if (uniq.includes(other.id)) mapa.set(other.id, other)
      }
      const grupo: ClienteCpfResumo[] = uniq.map((id) => {
        const c = mapa.get(id)
        return {
          id,
          name: c?.name || null,
          cpf: c?.cpf || item.cpf,
        }
      })
      setMergeClientes(grupo)
    }

    const labelTrigger = value
      ? nomeTitleCase(selected?.name) || placeholder
      : allowNone
        ? noneLabel
        : placeholder

    const panel = (
      <div
        role="listbox"
        aria-label={ariaLabel}
        className={
          isMobile
            ? 'fixed inset-x-0 bottom-0 z-[90] max-h-[85vh] flex flex-col rounded-t-2xl shadow-2xl'
            : dropUp
              ? 'absolute left-0 right-0 bottom-full mb-1.5 z-[120] max-h-[min(70vh,420px)] flex flex-col rounded-2xl shadow-xl overflow-hidden'
              : 'absolute left-0 right-0 top-full mt-1.5 z-[120] max-h-[min(70vh,420px)] flex flex-col rounded-2xl shadow-xl overflow-hidden'
        }
        style={{
          background: panelBg,
          border: panelBorder,
          ...(isMobile
            ? { paddingBottom: 'env(safe-area-inset-bottom, 0px)' }
            : {}),
        }}
        onKeyDown={onKeyDownList}
      >
        {isMobile ? (
          <div
            className="flex items-center justify-between px-4 pt-3 pb-2"
            style={{ borderBottom: isLight ? '1px solid #EEE' : '1px solid rgba(255,255,255,0.06)' }}
          >
            <span className="text-sm font-bold" style={{ color: text }}>
              Cliente
            </span>
            <button type="button" onClick={fechar} aria-label="Fechar" style={{ color: muted }}>
              <X size={18} />
            </button>
          </div>
        ) : null}

        <div className="p-2 sticky top-0" style={{ background: panelBg }}>
          <div
            className="flex items-center gap-2 px-3 rounded-xl"
            style={{
              height: 40,
              background: isLight ? '#F5F5F5' : 'rgba(255,255,255,0.04)',
              border: isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <Search size={14} style={{ color: muted }} className="shrink-0" />
            <input
              ref={searchRef}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={onKeyDownList}
              placeholder="Buscar cliente por nome ou CPF..."
              className="flex-1 bg-transparent outline-none text-sm"
              style={{ color: text }}
              aria-autocomplete="list"
              aria-controls="cliente-combobox-list"
            />
            {loading ? <Loader2 size={14} className="animate-spin" style={{ color: muted }} /> : null}
          </div>
        </div>

        <div
          id="cliente-combobox-list"
          ref={listRef}
          className="overflow-y-auto flex-1 px-1.5 pb-2"
          onScroll={(e) => {
            const el = e.currentTarget
            if (!hasMore || loadingMore || loading) return
            if (el.scrollTop + el.clientHeight >= el.scrollHeight - 48) {
              void carregar(page + 1, true)
            }
          }}
        >
          {rows.map((row, idx) => {
            const active = idx === highlight
            if (row.kind === 'none') {
              return (
                <button
                  key="__none"
                  type="button"
                  data-idx={idx}
                  role="option"
                  aria-selected={!value}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-sm flex items-center gap-2"
                  style={{
                    background: active || !value ? selectedBg : 'transparent',
                    color: text,
                  }}
                  onMouseEnter={() => setHighlight(idx)}
                  onClick={() => selecionar('', null)}
                >
                  {!value ? <Check size={14} color="#D4AF37" /> : <span className="w-3.5" />}
                  <span style={{ color: muted }}>{noneLabel}</span>
                </button>
              )
            }
            if (row.kind === 'create') {
              return (
                <button
                  key="__create"
                  type="button"
                  data-idx={idx}
                  role="option"
                  aria-selected={false}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-sm flex items-center gap-2 mt-1"
                  style={{
                    background: active ? highlightBg : 'transparent',
                    color: '#D4AF37',
                    borderTop: isLight ? '1px solid #EEE' : '1px solid rgba(255,255,255,0.06)',
                  }}
                  onMouseEnter={() => setHighlight(idx)}
                  onClick={() => setCadastroOpen(true)}
                >
                  <Plus size={14} />
                  <span className="font-semibold">Cadastrar novo cliente</span>
                </button>
              )
            }

            const item = row.item
            const isSel = value === item.id
            const loc = cidadeUfLabel(item.city, item.state)
            const cpfLabel = item.cpf ? cpfParcialMeio(item.cpf) : ''

            return (
              <div
                key={item.id}
                data-idx={idx}
                role="option"
                aria-selected={isSel}
                className="w-full px-3 py-2.5 rounded-xl text-sm cursor-pointer"
                style={{
                  background: active || isSel ? (isSel ? selectedBg : highlightBg) : 'transparent',
                }}
                onMouseEnter={() => setHighlight(idx)}
                onClick={() => selecionar(item.id, item)}
              >
                <div className="flex items-start gap-2">
                  {isSel ? (
                    <Check size={14} color="#D4AF37" className="mt-0.5 shrink-0" />
                  ) : (
                    <User size={14} style={{ color: muted }} className="mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate" style={{ color: text }}>
                      {nomeTitleCase(item.name) || 'Sem nome'}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                      {cpfLabel ? (
                        <span className="text-[11px] tabular-nums" style={{ color: muted }}>
                          {cpfLabel}
                        </span>
                      ) : null}
                      {loc ? (
                        <span className="text-[11px]" style={{ color: muted }}>
                          {loc}
                        </span>
                      ) : null}
                    </div>
                    {item.duplicado ? (
                      <button
                        type="button"
                        className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold"
                        style={{ color: '#F59E0B' }}
                        onClick={(e) => void abrirMesclar(item, e)}
                      >
                        <GitMerge size={11} />
                        Possível duplicado · Mesclar
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            )
          })}

          {!loading && itens.length === 0 ? (
            <p className="px-3 py-4 text-xs text-center" style={{ color: muted }}>
              Nenhum cliente encontrado
            </p>
          ) : null}

          {loadingMore ? (
            <div className="flex justify-center py-2">
              <Loader2 size={14} className="animate-spin" style={{ color: muted }} />
            </div>
          ) : null}
        </div>
      </div>
    )

    /* Evita borda dupla: callers passam `input-glass` / border no className (legado). */
    const wrapperClass = ['relative', 'w-full', className]
      .filter(Boolean)
      .join(' ')
      .replace(/\binput-glass\b/g, '')
      .replace(/\bborder(-[a-z0-9/[\]%.]+)?\b/gi, '')
      .replace(/\brounded(-\w+)?\b/g, '')
      .replace(/\s+/g, ' ')
      .trim()

    const triggerStyle: CSSProperties = {
      height: 44,
      background: triggerBg,
      border: triggerBorder,
      color: value ? text : muted,
      ...(style || {}),
    }
    // Uma única borda: ignore border* vindo do style do caller.
    delete triggerStyle.border
    delete triggerStyle.borderColor
    delete triggerStyle.borderWidth
    delete triggerStyle.borderStyle
    triggerStyle.border = triggerBorder
    if (style?.height != null) triggerStyle.height = style.height
    if (style?.minWidth != null) triggerStyle.minWidth = style.minWidth
    if (style?.fontSize != null) triggerStyle.fontSize = style.fontSize
    if (style?.borderRadius != null) triggerStyle.borderRadius = style.borderRadius
    if (style?.background != null) triggerStyle.background = style.background
    if (style?.color != null && value) triggerStyle.color = style.color

    return (
      <div ref={rootRef} className={wrapperClass}>
        <button
          ref={triggerRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel}
          className="w-full flex items-center gap-2 px-3 rounded-xl text-sm outline-none text-left disabled:opacity-50"
          style={triggerStyle}
          onClick={() => {
            if (disabled) return
            setOpen((v) => !v)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setOpen(true)
            }
          }}
        >
          <span className="flex-1 truncate">{labelTrigger}</span>
          <ChevronDown size={16} style={{ color: muted }} className="shrink-0" />
        </button>

        {open && !isMobile ? panel : null}
        {open && isMobile && mounted
          ? createPortal(
              <>
                <div
                  className="fixed inset-0 z-[89]"
                  style={{ background: 'rgba(0,0,0,0.55)' }}
                  onClick={fechar}
                />
                {panel}
              </>,
              document.body,
            )
          : null}

        <CadastroRapidoClienteModal
          open={cadastroOpen}
          onClose={() => setCadastroOpen(false)}
          isLight={isLight}
          nomeInicial={busca}
          onCreated={(cliente) => {
            selecionar(cliente.id, cliente)
          }}
        />

        <MesclarDuplicadosModal
          open={Boolean(mergeClientes)}
          onClose={() => setMergeClientes(null)}
          isLight={isLight}
          clientes={mergeClientes || []}
          onMerged={(principalId) => {
            const principal =
              (mergeClientes || []).find((c) => c.id === principalId) || null
            selecionar(
              principalId,
              principal
                ? {
                    id: principal.id,
                    name: principal.name || '',
                    cpf: principal.cpf,
                    city: null,
                    state: null,
                  }
                : { id: principalId, name: '', cpf: null, city: null, state: null },
            )
            void carregar(1, false)
          }}
        />
      </div>
    )
  },
)
