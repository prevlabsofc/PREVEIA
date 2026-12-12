'use client'

/**
 * Card inline do chat: caixinhas dos campos do modelo pessoal,
 * escolha de cliente cadastrado, prévia e geração DOCX.
 */

import { useEffect, useMemo, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { Download, Eye, EyeOff, Loader2, Search, User } from 'lucide-react'
import { PeticaoChatCard } from '@/components/ia/peticao/PeticaoChatCard'
import {
  AVISO_PDF_FIDELIDADE,
  previewComValores,
  rotuloAutorModelo,
} from '@/lib/modelos-pessoais/client'
import { CLIENTS_SELECT_SAFE } from '@/lib/clients-schema'
import type { IaToolCard } from '@/lib/ia-message'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type Card = Extract<IaToolCard, { kind: 'preencher_modelo_pessoal' }>

type ClienteHit = {
  id: string
  name: string
  cpf: string | null
  city: string | null
  state: string | null
}

export type PreencherModeloHandlers = {
  onPatch: (patch: Partial<Card>) => void
  onGerado?: (opts: { modeloId: string; nome: string }) => void
  onCancelar?: () => void
  /** Mapa chave→valor a partir de um cliente (pai busca e monta). */
  onCarregarCliente?: (clienteId: string) => Promise<Record<string, string> | null>
}

export function PreencherModeloPessoalCard({
  card,
  isLight,
  handlers,
}: {
  card: Card
  isLight: boolean
  handlers: PreencherModeloHandlers
}) {
  const done =
    card.status === 'done' ||
    card.status === 'cancelled' ||
    card.status === 'gerado'

  const [valores, setValores] = useState<Record<string, string>>(card.valores || {})
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState('')
  const [mostrarPrevia, setMostrarPrevia] = useState(false)
  const [buscaCliente, setBuscaCliente] = useState('')
  const [clientes, setClientes] = useState<ClienteHit[]>([])
  const [buscando, setBuscando] = useState(false)
  const [mostrarClientes, setMostrarClientes] = useState(false)

  useEffect(() => {
    setValores(card.valores || {})
  }, [card.valores, card.modeloId])

  const campos = useMemo(
    () =>
      card.variaveis?.length
        ? card.variaveis
        : [{ chave: 'nome_cliente', rotulo: 'Nome do cliente', origem: 'cliente' }],
    [card.variaveis],
  )

  const previa = useMemo(
    () => previewComValores(card.previewClone, valores).slice(0, 4000),
    [card.previewClone, valores],
  )

  function setCampo(chave: string, valor: string) {
    setValores((prev) => {
      const next = { ...prev, [chave]: valor }
      handlers.onPatch({ valores: next })
      return next
    })
  }

  async function buscarClientes() {
    const q = buscaCliente.trim()
    if (q.length < 2) {
      setErro('Digite ao menos 2 letras do nome ou CPF.')
      return
    }
    setBuscando(true)
    setErro('')
    try {
      let query = supabase
        .from('clients')
        .select('id, name, cpf, city, state')
        .order('name')
        .limit(12)
      if (/^\d/.test(q.replace(/\D/g, '')) && q.replace(/\D/g, '').length >= 3) {
        // CPF parcial — filtra no cliente
        const { data } = await supabase
          .from('clients')
          .select('id, name, cpf, city, state')
          .order('name')
          .limit(40)
        const dig = q.replace(/\D/g, '')
        setClientes(
          ((data || []) as ClienteHit[]).filter((c) =>
            String(c.cpf || '').replace(/\D/g, '').includes(dig),
          ).slice(0, 12),
        )
      } else {
        const { data, error } = await query.ilike('name', `%${q}%`)
        if (error) throw new Error(error.message)
        setClientes((data || []) as ClienteHit[])
      }
      setMostrarClientes(true)
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Falha ao buscar clientes')
    } finally {
      setBuscando(false)
    }
  }

  async function aplicarCliente(c: ClienteHit) {
    setBusy(true)
    setErro('')
    try {
      let mapa: Record<string, string> | null = null
      if (handlers.onCarregarCliente) {
        mapa = await handlers.onCarregarCliente(c.id)
      } else {
        const { data } = await supabase
          .from('clients')
          .select(CLIENTS_SELECT_SAFE)
          .eq('id', c.id)
          .maybeSingle()
        if (data) {
          const row = data as unknown as Record<string, unknown>
          const nasc = String(row.birth_date || row.birth_date || '')
          const nascBr = nasc
            ? nasc.slice(0, 10).split('-').reverse().join('/')
            : ''
          const base: Record<string, string> = {
            nome_cliente: String(row.name || ''),
            cliente_nome: String(row.name || ''),
            cpf_cliente: String(row.cpf || ''),
            cliente_cpf: String(row.cpf || ''),
            cpf: String(row.cpf || ''),
            endereco_cliente: String(row.address || ''),
            cliente_endereco: String(row.address || ''),
            endereco: String(row.address || ''),
            cidade: String(row.city || ''),
            estado: String(row.state || ''),
            telefone: String(row.phone || row.whatsapp || ''),
            email_cliente: String(row.email || ''),
            profissao: String(row.profession || ''),
            birth_date: nascBr,
          }
          mapa = {}
          for (const v of campos) {
            mapa[v.chave] = base[v.chave] || valores[v.chave] || ''
          }
        }
      }
      const next = { ...valores, ...(mapa || {}) }
      setValores(next)
      handlers.onPatch({
        valores: next,
        clienteId: c.id,
        clienteNome: c.name,
      })
      setMostrarClientes(false)
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Falha ao carregar cliente')
    } finally {
      setBusy(false)
    }
  }

  async function gerar() {
    setBusy(true)
    setErro('')
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) throw new Error('Sessão expirada')

      const formRevisao: Record<string, string> = {
        ...valores,
        nome: valores.cliente_nome || valores.nome_cliente || card.clienteNome || '',
        cpf: valores.cliente_cpf || valores.cpf_cliente || valores.cpf || '',
      }

      const res = await fetch(`/api/modelos-pessoais/${card.modeloId}/gerar`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clientId: card.clienteId || null,
          extras: valores,
          salvarDocumento: true,
          titulo: `${card.modeloNome} — ${card.clienteNome || valores.nome_cliente || valores.cliente_nome || 'Cliente'}`,
          formRevisao,
          cienciaAlertas: true,
          ignorarAlertas: true,
        }),
      })

      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        if (res.status === 409 && Array.isArray(json.alertas)) {
          throw new Error(
            json.mensagem ||
              'Há alertas na revisão. Corrija os campos ou confirme no modal de geração.',
          )
        }
        throw new Error(json.error || 'Falha ao gerar documento')
      }

      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${card.modeloNome || 'modelo'}.docx`
      a.click()
      URL.revokeObjectURL(url)

      handlers.onPatch({
        status: 'gerado',
        valores,
        downloadNome: `${card.modeloNome}.docx`,
      })
      handlers.onGerado?.({ modeloId: card.modeloId, nome: card.modeloNome })
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Erro ao gerar')
    } finally {
      setBusy(false)
    }
  }

  const corSec = isLight ? '#5E5E5E' : '#9ca3af'
  const painelBg = isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.03)'
  const borda = isLight ? '1px solid rgba(0,0,0,0.08)' : '1px solid rgba(255,255,255,0.08)'
  const corTexto = isLight ? '#1E1E1E' : '#F5F0E6'

  return (
    <PeticaoChatCard
      isLight={isLight}
      title="Campos do modelo"
      subtitle={
        card.autorNome
          ? `${card.modeloNome} · ${rotuloAutorModelo(card.autorNome)}`
          : card.modeloNome
      }
      done={done}
    >
      <p className="text-xs mb-2" style={{ color: corSec }}>
        {card.prompt}
      </p>

      {(card.avisoPdf || card.aviso) && (
        <p
          className="text-[11px] mb-3 px-2.5 py-2 rounded-lg"
          style={{
            background: 'rgba(245,158,11,0.1)',
            border: '1px solid rgba(245,158,11,0.35)',
            color: '#F59E0B',
          }}
        >
          {card.aviso || AVISO_PDF_FIDELIDADE}
        </p>
      )}

      {card.clienteNome && (
        <p className="text-[11px] mb-2" style={{ color: '#D4AF37' }}>
          Cliente: {card.clienteNome}
        </p>
      )}

      {!done && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
            {campos.map((v) => (
              <label
                key={v.chave}
                className="block rounded-xl px-3 py-2"
                style={{ background: painelBg, border: borda }}
              >
                <span className="text-[10px] font-medium" style={{ color: corSec }}>
                  {v.rotulo}
                </span>
                <input
                  className="w-full mt-0.5 bg-transparent text-sm outline-none"
                  style={{ color: corTexto }}
                  value={valores[v.chave] || ''}
                  onChange={(e) => setCampo(v.chave, e.target.value)}
                  placeholder={v.valorExemplo || `{{${v.chave}}}`}
                />
              </label>
            ))}
          </div>

          <div
            className="rounded-xl p-2.5 mb-3 space-y-2"
            style={{ background: painelBg, border: borda }}
          >
            <p className="text-[11px] font-semibold" style={{ color: corSec }}>
              Ou escolha um cliente cadastrado
            </p>
            <div className="flex gap-2">
              <input
                className="flex-1 rounded-lg px-2.5 py-1.5 text-xs outline-none"
                style={{
                  background: isLight ? '#fff' : 'rgba(0,0,0,0.25)',
                  border: borda,
                  color: corTexto,
                }}
                value={buscaCliente}
                onChange={(e) => setBuscaCliente(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void buscarClientes()
                  }
                }}
                placeholder="Nome ou CPF"
              />
              <button
                type="button"
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37' }}
                disabled={buscando}
                onClick={() => void buscarClientes()}
              >
                {buscando ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />}
                Buscar
              </button>
            </div>
            {mostrarClientes && (
              <ul className="space-y-1 max-h-40 overflow-y-auto">
                {clientes.length === 0 ? (
                  <li className="text-[11px]" style={{ color: corSec }}>
                    Nenhum cliente encontrado.
                  </li>
                ) : (
                  clientes.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        className="w-full text-left px-2 py-1.5 rounded-lg text-xs flex items-center gap-2"
                        style={{
                          background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)',
                        }}
                        onClick={() => void aplicarCliente(c)}
                      >
                        <User size={12} color="#D4AF37" />
                        <span className="font-semibold truncate">{c.name}</span>
                        <span style={{ color: corSec }} className="text-[10px] truncate">
                          {c.cpf || ''}
                          {c.city ? ` · ${c.city}` : ''}
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>

          {erro && (
            <p className="text-[11px] mb-2" style={{ color: '#f87171' }}>
              {erro}
            </p>
          )}

          {mostrarPrevia && (
            <pre
              className="text-[10px] whitespace-pre-wrap max-h-48 overflow-y-auto rounded-xl p-3 mb-3"
              style={{
                background: isLight ? '#fff' : 'rgba(0,0,0,0.35)',
                border: borda,
                color: corSec,
              }}
            >
              {previa || 'Prévia indisponível para este modelo.'}
            </pre>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
              style={{ background: 'rgba(212,175,55,0.12)', color: '#D4AF37' }}
              onClick={() => setMostrarPrevia((v) => !v)}
            >
              {mostrarPrevia ? <EyeOff size={12} /> : <Eye size={12} />}
              {mostrarPrevia ? 'Ocultar prévia' : 'Ver prévia'}
            </button>
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
              style={{
                background: 'var(--form-btn-primary-bg, #D9A21B)',
                color: 'var(--form-btn-primary-text, #18213A)',
              }}
              disabled={busy}
              onClick={() => void gerar()}
            >
              {busy ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
              Gerar DOCX
            </button>
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg text-[11px]"
              style={{ color: '#888' }}
              onClick={() => {
                handlers.onPatch({ status: 'cancelled' })
                handlers.onCancelar?.()
              }}
            >
              Cancelar
            </button>
          </div>
        </>
      )}

      {done && card.status === 'gerado' && (
        <p className="text-xs font-semibold" style={{ color: '#22C55E' }}>
          Documento gerado{card.downloadNome ? `: ${card.downloadNome}` : ''}.
        </p>
      )}
    </PeticaoChatCard>
  )
}
