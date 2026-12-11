'use client'

/**
 * Preenchimento de modelo pessoal com cards de variáveis
 * (autofill do cliente cadastrado) + revisão pré-geração.
 */

import { useEscapeKey } from '@/lib/use-escape-key'
import { useEffect, useMemo, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Download, Loader2, X } from 'lucide-react'
import {
  rotuloAutorModelo,
  type ModeloPessoal,
  type VariavelModeloPessoal,
} from '@/lib/modelos-pessoais/client'
import { ModalCienciaAlertas } from '@/components/ia/ToolCardView'
import type { AlertaRevisao } from '@/lib/ia/revisao-pre-geracao'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type Props = {
  open: boolean
  onClose: () => void
  modelo: ModeloPessoal
  cliente?: Record<string, any> | null
  isLight?: boolean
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

  const corTexto = isLight ? '#1E1E1E' : '#fff'
  const corSec = isLight ? '#5E5E5E' : '#9ca3af'
  const painelBg = isLight ? '#F7F7F7' : 'rgba(0,0,0,0.35)'
  const borda = isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.08)'

  const campos = useMemo(() => {
    const vars: VariavelModeloPessoal[] = modelo.variaveis || []
    return vars.length
      ? vars
      : [{ chave: 'nome_cliente', rotulo: 'Nome do cliente', origem: 'cliente' }]
  }, [modelo.variaveis])

  useEffect(() => {
    if (!open) return
    setErro('')
    setAlertas([])
    const init: Record<string, string> = {}
    if (cliente) {
      const mapa: Record<string, string> = {
        nome_cliente: cliente.name || '',
        cliente_nome: cliente.name || '',
        cpf_cliente: cliente.cpf || '',
        cliente_cpf: cliente.cpf || '',
        cpf: cliente.cpf || '',
        endereco_cliente: cliente.address || '',
        cliente_endereco: cliente.address || '',
        endereco: cliente.address || '',
        cidade: cliente.city || '',
        estado: cliente.state || '',
        telefone: cliente.phone || cliente.whatsapp || '',
        email_cliente: cliente.email || '',
        profissao: cliente.profession || '',
        data_nascimento: cliente.birth_date
          ? String(cliente.birth_date).slice(0, 10).split('-').reverse().join('/')
          : '',
      }
      for (const v of campos) {
        const canon = v.mapa_canonico || ''
        init[v.chave] =
          mapa[v.chave] ||
          (canon ? mapa[canon] : '') ||
          ''
      }
    } else {
      for (const v of campos) init[v.chave] = ''
    }
    setExtras(init)
  }, [open, cliente, campos])

  async function gerar(opts?: { ciencia?: boolean; ignorarAlertas?: boolean }) {
    setBusy(true)
    setErro('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) throw new Error('Sessão expirada')

      const formRevisao: Record<string, string> = {
        ...extras,
        nome: extras.cliente_nome || extras.nome_cliente || cliente?.name || '',
        cpf: extras.cliente_cpf || extras.cpf_cliente || extras.cpf || cliente?.cpf || '',
      }

      const res = await fetch(`/api/modelos-pessoais/${modelo.id}/gerar`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clientId: cliente?.id || null,
          extras,
          salvarDocumento: true,
          titulo: `${modelo.nome} — ${cliente?.name || 'Cliente'}`,
          cienciaAlertas: Boolean(opts?.ciencia),
          ignorarAlertas: Boolean(opts?.ignorarAlertas),
          formRevisao,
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

      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${modelo.nome}.docx`
      a.click()
      URL.revokeObjectURL(url)
      setAlertas([])
      onClose()
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Erro ao gerar')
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
            className="w-full max-w-2xl max-h-[90vh] overflow-hidden rounded-2xl flex flex-col"
            style={{
              background: isLight ? '#fff' : '#141820',
              border: borda,
            }}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)' }}>
              <div>
                <h2 className="font-bold" style={{ color: corTexto }}>{modelo.nome}</h2>
                <p className="text-xs mt-0.5" style={{ color: '#D4AF37' }}>
                  {rotuloAutorModelo(modelo.autor_nome)} · v{modelo.versao}
                </p>
              </div>
              <button type="button" onClick={onClose} className="p-2" style={{ color: corSec }}>
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {erro && (
                <div className="text-sm px-3 py-2 rounded-xl" style={{ background: 'rgba(239,68,68,0.12)', color: '#f87171' }}>
                  {erro}
                </div>
              )}

              {alertas.length > 0 && (
                <div className="rounded-xl p-3 space-y-2" style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)' }}>
                  <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: '#F59E0B' }}>
                    <AlertTriangle size={14} /> Revisão antes de gerar
                  </div>
                  <ul className="text-xs space-y-1" style={{ color: corSec }}>
                    {alertas.map((a) => (
                      <li key={a.id}>
                        <strong style={{ color: a.severidade === 'erro' ? '#f87171' : '#F59E0B' }}>{a.label}:</strong> {a.mensagem}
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

              <p className="text-xs" style={{ color: corSec }}>
                Preencha as variáveis do modelo. Campos do cliente cadastrado já vêm preenchidos quando disponíveis.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {campos.map((v) => (
                  <label key={v.chave} className="block rounded-xl p-3" style={{ background: painelBg, border: borda }}>
                    <span className="text-[11px] font-medium" style={{ color: corSec }}>{v.rotulo}</span>
                    <input
                      className="w-full mt-1 bg-transparent text-sm outline-none"
                      style={{ color: corTexto }}
                      value={extras[v.chave] || ''}
                      onChange={(e) => setExtras((prev) => ({ ...prev, [v.chave]: e.target.value }))}
                      placeholder={`{{${v.chave}}}`}
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="px-5 py-4 border-t flex justify-end" style={{ borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)' }}>
              <button
                type="button"
                className="btn-gold inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold"
                disabled={busy}
                onClick={() => void gerar()}
              >
                {busy ? <Loader2 className="animate-spin" size={14} /> : <Download size={14} />}
                Gerar DOCX
              </button>
            </div>
          </motion.div>
        </motion.div>
      </AnimatePresence>

      <ModalCienciaAlertas
        open={cienciaOpen}
        isLight={isLight}
        onCancel={() => setCienciaOpen(false)}
        onConfirm={() => {
          setCienciaOpen(false)
          void gerar({ ciencia: true, ignorarAlertas: true })
        }}
      />
    </>
  )
}
