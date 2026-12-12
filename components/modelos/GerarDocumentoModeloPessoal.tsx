'use client'

/**
 * Preenchimento de modelo pessoal:
 * - cliente cadastrado / caixinhas / texto livre
 * - só pergunta o que falta
 * - prévia com destaque amarelo
 * - DOCX + PDF; outro cliente; lote ZIP
 */

import { useEscapeKey } from '@/lib/use-escape-key'
import { useEffect, useMemo, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  Download,
  Loader2,
  Search,
  Users,
  X,
} from 'lucide-react'
import {
  precisaRevisaoVisual,
  FLAG_REVISAO_VISUAL_PDF,
  rotuloAutorModelo,
  type ModeloPessoal,
  type VariavelModeloPessoal,
} from '@/lib/modelos-pessoais/client'
import { ModalCienciaAlertas } from '@/components/ia/ToolCardView'
import type { AlertaRevisao } from '@/lib/ia/revisao-pre-geracao'
import { distribuirTextoLivreNosCampos } from '@/lib/modelos-pessoais/parse-texto-livre'
import {
  aplicarDadosNoPreview,
  highlightPreviewHtml,
  PLACEHOLDER_PREENCHER,
} from '@/lib/modelos-pessoais/preview-utils'
import { readLogoAlign } from '@/lib/documento-logo-prefs'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type ClienteMini = { id: string; name: string; cpf?: string | null }

type Props = {
  open: boolean
  onClose: () => void
  modelo: ModeloPessoal
  cliente?: Record<string, any> | null
  isLight?: boolean
}

function baixarBase64(b64: string, nome: string, mime: string) {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.click()
  URL.revokeObjectURL(url)
}

export function GerarDocumentoModeloPessoal({
  open,
  onClose,
  modelo,
  cliente = null,
  isLight = false,
}: Props) {
  useEscapeKey(open, onClose)

  const [extras, setExtras] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState('')
  const [alertas, setAlertas] = useState<AlertaRevisao[]>([])
  const [cienciaOpen, setCienciaOpen] = useState(false)
  const [modo, setModo] = useState<'caixas' | 'livre'>('caixas')
  const [textoLivre, setTextoLivre] = useState('')
  const [clienteSel, setClienteSel] = useState<ClienteMini | null>(
    cliente ? { id: cliente.id, name: cliente.name, cpf: cliente.cpf } : null,
  )
  const [buscaCliente, setBuscaCliente] = useState('')
  const [clientesFound, setClientesFound] = useState<ClienteMini[]>([])
  const [loteOpen, setLoteOpen] = useState(false)
  const [loteIds, setLoteIds] = useState<string[]>([])
  const [loteLista, setLoteLista] = useState<ClienteMini[]>([])

  const corTexto = isLight ? '#1E1E1E' : '#fff'
  const corSec = isLight ? '#5E5E5E' : '#9ca3af'
  const painelBg = isLight ? '#F7F7F7' : 'rgba(0,0,0,0.35)'
  const borda = isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.08)'

  const campos = useMemo(() => {
    const vars: VariavelModeloPessoal[] = (modelo.variaveis || []).filter(
      (v) => v.variavel !== false,
    )
    return vars.length
      ? vars
      : [{ chave: 'nome_cliente', rotulo: 'Nome do cliente', origem: 'cliente' }]
  }, [modelo.variaveis])

  const faltando = useMemo(
    () => campos.filter((v) => !(extras[v.chave] || '').trim()),
    [campos, extras],
  )

  const previewHtml = useMemo(() => {
    const texto = aplicarDadosNoPreview(modelo.preview_clone || '', extras)
    return highlightPreviewHtml(texto)
  }, [modelo.preview_clone, extras])

  function mapaDeCliente(c: Record<string, any> | null | undefined) {
    if (!c) return {}
    return {
      nome_cliente: c.name || '',
      cliente_nome: c.name || '',
      cpf_cliente: c.cpf || '',
      cliente_cpf: c.cpf || '',
      cpf: c.cpf || '',
      endereco_cliente: c.address || '',
      cliente_endereco: c.address || '',
      endereco: c.address || '',
      cidade: c.city || '',
      estado: c.state || '',
      telefone: c.phone || c.whatsapp || '',
      email_cliente: c.email || '',
      profissao: c.profession || '',
      data_nascimento: c.birth_date
        ? String(c.birth_date).slice(0, 10).split('-').reverse().join('/')
        : '',
    } as Record<string, string>
  }

  useEffect(() => {
    if (!open) return
    setErro('')
    setAlertas([])
    setLoteOpen(false)
    const init: Record<string, string> = {}
    const mapa = mapaDeCliente(cliente)
    for (const v of campos) {
      const canon = v.mapa_canonico || ''
      init[v.chave] = mapa[v.chave] || (canon ? mapa[canon] : '') || ''
    }
    setExtras(init)
    setClienteSel(cliente ? { id: cliente.id, name: cliente.name, cpf: cliente.cpf } : null)
  }, [open, cliente, campos])

  async function buscarClientes(q: string) {
    setBuscaCliente(q)
    if (q.trim().length < 2) {
      setClientesFound([])
      return
    }
    const { data } = await supabase
      .from('clients')
      .select('id, name, cpf')
      .ilike('name', `%${q.trim()}%`)
      .order('name')
      .limit(12)
    setClientesFound((data as ClienteMini[]) || [])
  }

  async function escolherCliente(c: ClienteMini) {
    setClienteSel(c)
    setBuscaCliente('')
    setClientesFound([])
    const { data } = await supabase.from('clients').select('*').eq('id', c.id).maybeSingle()
    const mapa = mapaDeCliente(data)
    setExtras((prev) => {
      const next = { ...prev }
      for (const v of campos) {
        const canon = v.mapa_canonico || ''
        const val = mapa[v.chave] || (canon ? mapa[canon] : '') || ''
        if (val) next[v.chave] = val
      }
      return next
    })
  }

  function aplicarTextoLivre() {
    const dist = distribuirTextoLivreNosCampos(textoLivre, campos)
    setExtras((prev) => ({ ...prev, ...dist }))
    setModo('caixas')
  }

  function resetParaOutroCliente() {
    setClienteSel(null)
    setExtras((prev) => {
      const next = { ...prev }
      for (const v of campos) {
        if (v.origem === 'cliente' || /cliente|cpf|nome|endereco|nascimento/i.test(v.chave)) {
          next[v.chave] = ''
        }
      }
      return next
    })
    setErro('')
    setAlertas([])
  }

  async function gerar(opts?: {
    ciencia?: boolean
    ignorarAlertas?: boolean
    formato?: 'docx' | 'pdf' | 'ambos'
  }) {
    setBusy(true)
    setErro('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) throw new Error('Sessão expirada')

      const formRevisao: Record<string, string> = {
        ...extras,
        nome: extras.cliente_nome || extras.nome_cliente || clienteSel?.name || '',
        cpf: extras.cliente_cpf || extras.cpf_cliente || extras.cpf || clienteSel?.cpf || '',
      }

      const formato = opts?.formato || 'ambos'
      const res = await fetch(`/api/modelos-pessoais/${modelo.id}/gerar`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clientId: clienteSel?.id || null,
          extras,
          salvarDocumento: true,
          titulo: `${modelo.nome} — ${clienteSel?.name || 'Cliente'}`,
          cienciaAlertas: Boolean(opts?.ciencia),
          ignorarAlertas: Boolean(opts?.ignorarAlertas),
          formRevisao,
          formato,
          // Preferência de Ajustes > Documentos (localStorage); server embute logo.
          logo_align: readLogoAlign(),
          incluir_logo: true,
        }),
      })

      if (res.status === 409) {
        const json = await res.json()
        setAlertas(json.alertas || [])
        setBusy(false)
        return
      }

      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        throw new Error(json.error || 'Falha ao gerar')
      }

      if (formato === 'ambos') {
        const json = await res.json()
        if (json.docxBase64) {
          baixarBase64(
            json.docxBase64,
            `${json.titulo || modelo.nome}.docx`,
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          )
        }
        if (json.pdfBase64) {
          baixarBase64(json.pdfBase64, `${json.titulo || modelo.nome}.pdf`, 'application/pdf')
        }
      } else {
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${modelo.nome}.${formato === 'pdf' ? 'pdf' : 'docx'}`
        a.click()
        URL.revokeObjectURL(url)
      }
      setAlertas([])
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Erro ao gerar')
    } finally {
      setBusy(false)
    }
  }

  async function abrirLote() {
    setLoteOpen(true)
    const { data } = await supabase
      .from('clients')
      .select('id, name, cpf')
      .order('name')
      .limit(80)
    setLoteLista((data as ClienteMini[]) || [])
  }

  async function gerarLote() {
    if (!loteIds.length) return
    setBusy(true)
    setErro('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) throw new Error('Sessão expirada')
      const res = await fetch(`/api/modelos-pessoais/${modelo.id}/gerar-lote`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ clientIds: loteIds, extrasGlobais: extras }),
      })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        throw new Error(json.error || 'Falha no lote')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${modelo.nome}_lote.zip`
      a.click()
      URL.revokeObjectURL(url)
      setLoteOpen(false)
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Erro no lote')
    } finally {
      setBusy(false)
    }
  }

  if (!open) return null

  return (
    <>
      <AnimatePresence>
        <motion.div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.55)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl max-h-[92vh] overflow-hidden rounded-2xl flex flex-col"
            style={{
              background: isLight ? '#fff' : '#141820',
              border: borda,
            }}
          >
            <div
              className="flex items-center justify-between px-5 py-4 border-b"
              style={{ borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)' }}
            >
              <div>
                <h2 className="font-bold" style={{ color: corTexto }}>
                  {modelo.nome}
                </h2>
                <p className="text-xs mt-0.5" style={{ color: '#D4AF37' }}>
                  {rotuloAutorModelo(modelo.autor_nome)} · v{modelo.versao}
                  {precisaRevisaoVisual(modelo) ? ` · ${FLAG_REVISAO_VISUAL_PDF}` : ''}
                </p>
              </div>
              <button type="button" onClick={onClose} className="p-2" style={{ color: corSec }}>
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-3">
                  {erro && (
                    <div
                      className="text-sm px-3 py-2 rounded-xl"
                      style={{ background: 'rgba(239,68,68,0.12)', color: '#f87171' }}
                    >
                      {erro}
                    </div>
                  )}

                  {alertas.length > 0 && (
                    <div
                      className="rounded-xl p-3 space-y-2"
                      style={{
                        background: 'rgba(245,158,11,0.1)',
                        border: '1px solid rgba(245,158,11,0.3)',
                      }}
                    >
                      <div
                        className="flex items-center gap-2 text-sm font-semibold"
                        style={{ color: '#F59E0B' }}
                      >
                        <AlertTriangle size={14} /> Revisão antes de gerar
                      </div>
                      <ul className="text-xs space-y-1" style={{ color: corSec }}>
                        {alertas.map((a) => (
                          <li key={a.id}>
                            <strong
                              style={{
                                color: a.severidade === 'erro' ? '#f87171' : '#F59E0B',
                              }}
                            >
                              {a.label}:
                            </strong>{' '}
                            {a.mensagem}
                          </li>
                        ))}
                      </ul>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          className="px-3 py-1.5 rounded-lg text-xs font-bold"
                          style={{ background: painelBg, color: corTexto, border: borda }}
                          onClick={() => setAlertas([])}
                        >
                          Corrigir campos
                        </button>
                        <button
                          type="button"
                          className="px-3 py-1.5 rounded-lg text-xs font-bold"
                          style={{ background: 'rgba(245,158,11,0.2)', color: '#F59E0B' }}
                          onClick={() => setCienciaOpen(true)}
                        >
                          Gerar mesmo assim
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-[11px] font-medium" style={{ color: corSec }}>
                      Cliente cadastrado
                    </label>
                    <div className="relative mt-1">
                      <Search
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2"
                        style={{ color: corSec }}
                      />
                      <input
                        className="w-full pl-9 pr-3 py-2 rounded-xl text-sm"
                        style={{ background: painelBg, border: borda, color: corTexto }}
                        placeholder={clienteSel ? clienteSel.name : 'Buscar cliente…'}
                        value={buscaCliente}
                        onChange={(e) => void buscarClientes(e.target.value)}
                      />
                    </div>
                    {clientesFound.length > 0 && (
                      <div
                        className="mt-1 rounded-xl overflow-hidden max-h-40 overflow-y-auto"
                        style={{ border: borda, background: painelBg }}
                      >
                        {clientesFound.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            className="w-full text-left px-3 py-2 text-xs hover:opacity-80"
                            style={{ color: corTexto }}
                            onClick={() => void escolherCliente(c)}
                          >
                            {c.name}
                            {c.cpf ? ` · ${c.cpf}` : ''}
                          </button>
                        ))}
                      </div>
                    )}
                    {clienteSel && faltando.length > 0 && (
                      <p className="text-[11px] mt-1" style={{ color: '#F59E0B' }}>
                        Faltam: {faltando.map((f) => f.rotulo).join(', ')}
                      </p>
                    )}
                  </div>

                  <div className="flex gap-2 text-[11px]">
                    <button
                      type="button"
                      className="px-2.5 py-1 rounded-lg font-semibold"
                      style={{
                        background: modo === 'caixas' ? 'rgba(212,175,55,0.16)' : painelBg,
                        color: modo === 'caixas' ? '#D4AF37' : corSec,
                        border: borda,
                      }}
                      onClick={() => setModo('caixas')}
                    >
                      Caixinhas
                    </button>
                    <button
                      type="button"
                      className="px-2.5 py-1 rounded-lg font-semibold"
                      style={{
                        background: modo === 'livre' ? 'rgba(212,175,55,0.16)' : painelBg,
                        color: modo === 'livre' ? '#D4AF37' : corSec,
                        border: borda,
                      }}
                      onClick={() => setModo('livre')}
                    >
                      Texto livre
                    </button>
                  </div>

                  {modo === 'livre' ? (
                    <div className="space-y-2">
                      <textarea
                        className="w-full px-3 py-2 rounded-xl text-sm min-h-[100px]"
                        style={{ background: painelBg, border: borda, color: corTexto }}
                        placeholder="Ex.: cliente Maria Silva, CPF 123.456.789-00, nascida em 01/02/1980…"
                        value={textoLivre}
                        onChange={(e) => setTextoLivre(e.target.value)}
                      />
                      <button
                        type="button"
                        className="px-3 py-1.5 rounded-lg text-xs font-bold"
                        style={{ background: 'rgba(212,175,55,0.16)', color: '#D4AF37' }}
                        onClick={aplicarTextoLivre}
                      >
                        Distribuir nos campos
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(faltando.length && clienteSel ? faltando : campos).map((v) => {
                        const vazio = !(extras[v.chave] || '').trim()
                        return (
                          <label
                            key={v.chave}
                            className="block rounded-xl p-3"
                            style={{
                              background: painelBg,
                              border: vazio
                                ? '1px solid rgba(254,240,138,0.7)'
                                : borda,
                            }}
                          >
                            <span className="text-[11px] font-medium" style={{ color: corSec }}>
                              {v.rotulo}
                              {v.valor_exemplo ? (
                                <span className="opacity-60"> · ex.: {v.valor_exemplo}</span>
                              ) : null}
                            </span>
                            <input
                              className="w-full mt-1 bg-transparent text-sm outline-none"
                              style={{ color: corTexto }}
                              value={extras[v.chave] || ''}
                              onChange={(e) =>
                                setExtras((prev) => ({ ...prev, [v.chave]: e.target.value }))
                              }
                              placeholder={PLACEHOLDER_PREENCHER}
                            />
                          </label>
                        )
                      })}
                    </div>
                  )}
                </div>

                <div
                  className="rounded-xl overflow-hidden flex flex-col min-h-[240px]"
                  style={{ border: borda }}
                >
                  <div
                    className="px-3 py-2 text-xs font-bold"
                    style={{ background: painelBg, color: corSec }}
                  >
                    Prévia (campos em amarelo)
                  </div>
                  <div
                    className="flex-1 p-3 text-[11px] leading-relaxed overflow-y-auto max-h-[50vh]"
                    style={{ color: corTexto }}
                    dangerouslySetInnerHTML={{ __html: previewHtml }}
                  />
                </div>
              </div>
            </div>

            <div
              className="px-5 py-4 border-t flex flex-wrap gap-2 justify-between"
              style={{ borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)' }}
            >
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="px-3 py-2 rounded-xl text-xs font-semibold"
                  style={{ border: borda, color: corSec }}
                  onClick={resetParaOutroCliente}
                >
                  Gerar para outro cliente
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold"
                  style={{ border: borda, color: corSec }}
                  onClick={() => void abrirLote()}
                >
                  <Users size={12} /> Gerar em lote
                </button>
              </div>
              <button
                type="button"
                className="btn-gold inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold"
                disabled={busy}
                onClick={() => void gerar({ formato: 'ambos' })}
              >
                {busy ? <Loader2 className="animate-spin" size={14} /> : <Download size={14} />}
                Gerar DOCX e PDF
              </button>
            </div>
          </motion.div>
        </motion.div>
      </AnimatePresence>

      {loteOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.55)' }}
          onClick={() => setLoteOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[80vh] overflow-hidden rounded-2xl flex flex-col"
            style={{ background: isLight ? '#fff' : '#141820', border: borda }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 font-bold text-sm" style={{ color: corTexto }}>
              Gerar em lote (ZIP)
            </div>
            <div className="flex-1 overflow-y-auto px-4 space-y-1 pb-3">
              {loteLista.map((c) => {
                const on = loteIds.includes(c.id)
                return (
                  <label
                    key={c.id}
                    className="flex items-center gap-2 text-xs py-1.5 cursor-pointer"
                    style={{ color: corTexto }}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() =>
                        setLoteIds((prev) =>
                          on ? prev.filter((x) => x !== c.id) : [...prev, c.id],
                        )
                      }
                    />
                    {c.name}
                  </label>
                )
              })}
            </div>
            <div className="px-4 py-3 flex justify-end gap-2 border-t" style={{ borderColor: isLight ? '#eee' : 'rgba(255,255,255,0.06)' }}>
              <button
                type="button"
                className="px-3 py-2 text-xs"
                style={{ color: corSec }}
                onClick={() => setLoteOpen(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-gold px-4 py-2 rounded-xl text-xs font-bold"
                disabled={busy || !loteIds.length}
                onClick={() => void gerarLote()}
              >
                {busy ? <Loader2 className="animate-spin inline" size={12} /> : null}{' '}
                Gerar {loteIds.length} arquivo(s)
              </button>
            </div>
          </div>
        </div>
      )}

      <ModalCienciaAlertas
        open={cienciaOpen}
        isLight={isLight}
        onCancel={() => setCienciaOpen(false)}
        onConfirm={() => {
          setCienciaOpen(false)
          void gerar({ ciencia: true, ignorarAlertas: true, formato: 'ambos' })
        }}
      />
    </>
  )
}
