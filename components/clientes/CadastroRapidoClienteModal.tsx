'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import { LargeModal } from '@/components/ui/LargeModal'
import { AvisoCpfDuplicado } from '@/components/clientes/ClientesDuplicadosBanner'
import { fetchJson, mensagemErroApi } from '@/lib/http'
import { mascaraCPF } from '@/lib/validar-form-peticao'
import { mascaraTelefone } from '@/lib/mascaras-documento'
import { createClientComponentClient } from '@/lib/supabase/client'
import type { ClienteComboboxItem } from '@/lib/cliente-combobox'

type Props = {
  open: boolean
  onClose: () => void
  onCreated: (cliente: ClienteComboboxItem) => void
  isLight?: boolean
  /** Prefill do nome a partir da busca digitada. */
  nomeInicial?: string
}

export function CadastroRapidoClienteModal({
  open,
  onClose,
  onCreated,
  isLight = false,
  nomeInicial = '',
}: Props) {
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const [name, setName] = useState('')
  const [cpf, setCpf] = useState('')
  const [phone, setPhone] = useState('')
  const [city, setCity] = useState('')
  const [state, setStateUf] = useState('')
  const [saving, setSaving] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [cpfDuplicado, setCpfDuplicado] = useState<{
    id: string
    name: string
  } | null>(null)

  useEffect(() => {
    if (!open) return
    setName(nomeInicial || '')
    setCpf('')
    setPhone('')
    setCity('')
    setStateUf('')
    setErro(null)
    setCpfDuplicado(null)
  }, [open, nomeInicial])

  const inputStyle: CSSProperties = {
    width: '100%',
    height: 44,
    borderRadius: 12,
    padding: '0 12px',
    outline: 'none',
    background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)',
    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(212,175,55,0.2)',
    color: isLight ? '#1E1E1E' : '#fff',
  }

  async function salvar() {
    const nome = name.trim()
    if (!nome) {
      setErro('Informe o nome do cliente')
      return
    }
    setSaving(true)
    setErro(null)
    setCpfDuplicado(null)
    try {
      const supabase = createClientComponentClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()
      const token = session?.access_token

      const result = await fetchJson<{
        ok?: boolean
        id?: string | null
        error?: string
        cliente?: { id: string; name?: string | null; cpf?: string | null }
        mensagem?: string
      }>('/api/clientes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: nome,
          cpf: cpf || null,
          phone: phone || null,
          city: city || null,
          state: state || null,
          status: 'active',
        }),
        toast: false,
        friendlyError: 'Não foi possível cadastrar o cliente.',
      })

      if (!result.ok) {
        const body = result.data
        if (result.status === 409 || body?.error === 'cpf_duplicado') {
          if (body?.cliente?.id) {
            setCpfDuplicado({
              id: body.cliente.id,
              name: body.cliente.name || 'Cliente existente',
            })
          }
          setErro(body?.mensagem || 'Já existe um cliente com este CPF')
          return
        }
        setErro(
          body
            ? mensagemErroApi(body, result.error.friendlyMessage)
            : result.error.friendlyMessage,
        )
        return
      }

      const id = result.data?.id
      if (!id) {
        setErro('Cadastro sem retorno de id')
        return
      }

      onCreated({
        id,
        name: nome,
        cpf: cpf || null,
        city: city || null,
        state: state || null,
      })
      onClose()
    } catch {
      setErro('Falha de rede ao cadastrar')
    } finally {
      setSaving(false)
    }
  }

  return (
    <LargeModal
      open={open}
      onClose={onClose}
      title="Cadastrar novo cliente"
      isLight={isLight}
      dirty={Boolean(name || cpf || phone || city || state)}
      footer={(requestClose) => (
        <>
          <button
            type="button"
            disabled={saving}
            onClick={requestClose}
            className="h-11 rounded-xl px-4 text-sm"
            style={{ border: '1px solid rgba(255,255,255,0.1)', color: muted }}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void salvar()}
            className="btn-gold inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : null}
            Salvar e selecionar
          </button>
        </>
      )}
    >
      <p className="text-xs mb-4" style={{ color: muted }}>
        Cadastro rápido — você pode completar os demais dados na ficha do cliente.
      </p>
      <div className="space-y-3">
        <div>
          <label
            className="block text-[10px] font-bold tracking-widest mb-1.5"
            style={{ color: 'rgba(212,175,55,0.7)' }}
          >
            NOME COMPLETO*
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Fernanda Barreiros"
            style={inputStyle}
            autoFocus
            spellCheck
          />
        </div>
        <div>
          <label
            className="block text-[10px] font-bold tracking-widest mb-1.5"
            style={{ color: 'rgba(212,175,55,0.7)' }}
          >
            CPF
          </label>
          <input
            value={cpf}
            onChange={(e) => {
              setCpfDuplicado(null)
              setCpf(mascaraCPF(e.target.value))
            }}
            placeholder="000.000.000-00"
            maxLength={14}
            style={inputStyle}
          />
          {cpfDuplicado ? (
            <div className="mt-2">
              <AvisoCpfDuplicado
                clienteId={cpfDuplicado.id}
                clienteNome={cpfDuplicado.name}
                isLight={isLight}
                onDismiss={() => setCpfDuplicado(null)}
              />
            </div>
          ) : null}
        </div>
        <div>
          <label
            className="block text-[10px] font-bold tracking-widest mb-1.5"
            style={{ color: 'rgba(212,175,55,0.7)' }}
          >
            TELEFONE
          </label>
          <input
            value={phone}
            onChange={(e) => setPhone(mascaraTelefone(e.target.value))}
            placeholder="(99) 9 9999-9999"
            style={inputStyle}
            inputMode="tel"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              className="block text-[10px] font-bold tracking-widest mb-1.5"
              style={{ color: 'rgba(212,175,55,0.7)' }}
            >
              CIDADE
            </label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Cidade"
              style={inputStyle}
              spellCheck
            />
          </div>
          <div>
            <label
              className="block text-[10px] font-bold tracking-widest mb-1.5"
              style={{ color: 'rgba(212,175,55,0.7)' }}
            >
              UF
            </label>
            <input
              value={state}
              onChange={(e) => setStateUf(e.target.value.toUpperCase().slice(0, 2))}
              placeholder="UF"
              maxLength={2}
              style={inputStyle}
            />
          </div>
        </div>
        {erro ? (
          <p className="text-xs flex items-center gap-1" style={{ color: '#EF4444' }}>
            <AlertCircle size={12} /> {erro}
          </p>
        ) : null}
      </div>
    </LargeModal>
  )
}
