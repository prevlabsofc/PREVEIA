'use client'

import { useEffect, useMemo, useState } from 'react'
import { Loader2, Save, X } from 'lucide-react'
import { showToast } from '@/lib/ui/toast'
import { createClientComponentClient } from '@/lib/supabase/client'
import {
  emitOfficeUpdated,
  emitProfileUpdated,
} from '@/lib/perfil/profile-events'
import {
  SOBRE_AREA_ITEM_MAX,
  SOBRE_AREAS_MAX,
  SOBRE_SLOGAN_MAX,
  SOBRE_TEXTO_MAX,
  parseSobreEscritorio,
} from '@/lib/sobre-escritorio/schema'
import { cardDeFormPreview } from '@/lib/sobre-escritorio/carregar'
import { formatarEnderecoSobre } from '@/lib/sobre-escritorio/formatar-endereco'
import { SobreEscritorioCard } from '@/components/layout/SobreEscritorioCard'

type ContatoPreview = {
  telefone?: string | null
  email?: string | null
  endereco?: string | null
  logoUrl?: string | null
  nome: string
}

type Props = {
  isLight?: boolean
  /** Owner/admin com edit_office — vê campos editáveis */
  canEdit: boolean
  /** Autônomo grava em lawyers; equipe em offices via RPC */
  modo: 'office' | 'lawyer'
  lawyerId: string
  officeId: string | null
  contato: ContatoPreview
  labelCls: string
  inputCls: string
}

type FormState = {
  slogan: string
  texto: string
  areas: string[]
  exibir: boolean
}

const EMPTY: FormState = {
  slogan: '',
  texto: '',
  areas: [],
  exibir: true,
}

export function SobreEscritorioSection({
  isLight,
  canEdit,
  modo,
  lawyerId,
  officeId,
  contato,
  labelCls,
  inputCls,
}: Props) {
  const [form, setForm] = useState<FormState>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [chipDraft, setChipDraft] = useState('')
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setLoadFailed(false)
      const supabase = createClientComponentClient()
      try {
        if (modo === 'lawyer') {
          const { data, error } = await supabase
            .from('lawyers')
            .select('sobre_slogan, sobre_texto, sobre_areas, sobre_exibir')
            .eq('id', lawyerId)
            .maybeSingle()
          if (cancelled) return
          if (error) {
            if (/column|42703|does not exist/i.test(error.message || '')) {
              setLoadFailed(true)
            } else {
              showToast('Não foi possível carregar o Sobre.')
              setLoadFailed(true)
            }
            return
          }
          const row = data as {
            sobre_slogan?: string | null
            sobre_texto?: string | null
            sobre_areas?: string[] | null
            sobre_exibir?: boolean | null
          } | null
          setForm({
            slogan: String(row?.sobre_slogan || ''),
            texto: String(row?.sobre_texto || ''),
            areas: Array.isArray(row?.sobre_areas) ? row!.sobre_areas!.filter(Boolean) : [],
            exibir: row?.sobre_exibir !== false,
          })
        } else if (officeId) {
          const { data, error } = await supabase
            .from('offices')
            .select('sobre_slogan, sobre_texto, sobre_areas, sobre_exibir')
            .eq('id', officeId)
            .maybeSingle()
          if (cancelled) return
          if (error) {
            if (/column|42703|does not exist/i.test(error.message || '')) {
              setLoadFailed(true)
            } else {
              showToast('Não foi possível carregar o Sobre.')
              setLoadFailed(true)
            }
            return
          }
          const row = data as {
            sobre_slogan?: string | null
            sobre_texto?: string | null
            sobre_areas?: string[] | null
            sobre_exibir?: boolean | null
          } | null
          setForm({
            slogan: String(row?.sobre_slogan || ''),
            texto: String(row?.sobre_texto || ''),
            areas: Array.isArray(row?.sobre_areas) ? row!.sobre_areas!.filter(Boolean) : [],
            exibir: row?.sobre_exibir !== false,
          })
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [modo, lawyerId, officeId])

  const preview = useMemo(
    () =>
      cardDeFormPreview({
        fonte: modo,
        nome: contato.nome,
        logoUrl: contato.logoUrl,
        slogan: form.slogan,
        texto: form.texto,
        areas: form.areas,
        telefone: contato.telefone,
        email: contato.email,
        endereco: contato.endereco,
        exibir: form.exibir,
      }),
    [form, contato, modo],
  )

  function addArea(raw: string) {
    const v = raw.trim().slice(0, SOBRE_AREA_ITEM_MAX)
    if (!v) return
    setForm((f) => {
      if (f.areas.length >= SOBRE_AREAS_MAX) return f
      if (f.areas.some((a) => a.toLowerCase() === v.toLowerCase())) return f
      return { ...f, areas: [...f.areas, v] }
    })
    setChipDraft('')
  }

  function removeArea(idx: number) {
    setForm((f) => ({ ...f, areas: f.areas.filter((_, i) => i !== idx) }))
  }

  async function salvar() {
    if (!canEdit) return
    const parsed = parseSobreEscritorio({
      sobre_slogan: form.slogan,
      sobre_texto: form.texto,
      sobre_areas: form.areas,
      sobre_exibir: form.exibir,
    })
    if (!parsed.ok) {
      showToast(parsed.error)
      return
    }

    setSaving(true)
    try {
      // Validação server-side (zod na API)
      const res = await fetch('/api/sobre-escritorio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modo,
          ...parsed.data,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        error?: string
        ok?: boolean
      }
      if (!res.ok) {
        showToast(json.error || 'Não foi possível salvar.')
        return
      }

      // Eventos já disparam na API; reforço local para preview imediato
      if (modo === 'lawyer') {
        emitProfileUpdated()
      } else {
        emitOfficeUpdated()
      }
      showToast('Sobre salvo.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm" style={{ color: '#888' }}>
        <Loader2 size={16} className="animate-spin" style={{ color: '#D4AF37' }} />
        Carregando Sobre…
      </div>
    )
  }

  if (loadFailed) {
    return (
      <p className="text-xs py-3" style={{ color: '#888' }}>
        {/* TODO-INTEGRACAO: aplicar migration 20270108_D_sobre_escritorio no Supabase */}
        A seção Sobre ainda não está disponível neste ambiente (migration pendente).
      </p>
    )
  }

  return (
    <div className="space-y-4 pt-4 border-t" style={{ borderColor: 'rgba(255,255,255,0.06)' }} data-testid="sobre-escritorio-section">
      <div>
        <h3 className="font-bold text-sm" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
          Sobre {modo === 'lawyer' ? 'mim' : 'o escritório'}
        </h3>
        <p className="text-[11px] mt-1" style={{ color: '#666' }}>
          Aparece ao clicar na logo do menu. Texto puro (sem HTML). Contatos vêm do cadastro
          institucional.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          {canEdit ? (
            <>
              <div>
                <label className={labelCls} style={{ color: '#bbb' }}>
                  Slogan ({form.slogan.length}/{SOBRE_SLOGAN_MAX})
                </label>
                <input
                  value={form.slogan}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      slogan: e.target.value.slice(0, SOBRE_SLOGAN_MAX),
                    }))
                  }
                  maxLength={SOBRE_SLOGAN_MAX}
                  placeholder="Ex.: Previdenciário com atenção humana"
                  className={inputCls}
                  style={{ height: 48 }}
                />
              </div>
              <div>
                <label className={labelCls} style={{ color: '#bbb' }}>
                  Sobre nós ({form.texto.length}/{SOBRE_TEXTO_MAX})
                </label>
                <textarea
                  value={form.texto}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      texto: e.target.value.slice(0, SOBRE_TEXTO_MAX),
                    }))
                  }
                  maxLength={SOBRE_TEXTO_MAX}
                  placeholder="Conte a história do escritório em poucas linhas…"
                  className={inputCls}
                  style={{ minHeight: 120, resize: 'vertical', paddingTop: 12 }}
                />
              </div>
              <div>
                <label className={labelCls} style={{ color: '#bbb' }}>
                  Áreas de atuação ({form.areas.length}/{SOBRE_AREAS_MAX})
                </label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {form.areas.map((a, i) => (
                    <span
                      key={`${a}-${i}`}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full"
                      style={{
                        border: '1px solid rgba(212,175,55,0.35)',
                        color: '#D4AF37',
                      }}
                    >
                      {a}
                      <button
                        type="button"
                        aria-label={`Remover ${a}`}
                        onClick={() => removeArea(i)}
                        className="opacity-70 hover:opacity-100"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
                {form.areas.length < SOBRE_AREAS_MAX ? (
                  <div className="flex gap-2">
                    <input
                      value={chipDraft}
                      onChange={(e) =>
                        setChipDraft(e.target.value.slice(0, SOBRE_AREA_ITEM_MAX))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addArea(chipDraft)
                        }
                      }}
                      placeholder="Ex.: Aposentadoria · Enter para adicionar"
                      className={inputCls}
                      style={{ height: 40, flex: 1 }}
                    />
                    <button
                      type="button"
                      onClick={() => addArea(chipDraft)}
                      className="px-3 rounded-xl text-xs font-medium"
                      style={{
                        border: '1px solid rgba(212,175,55,0.35)',
                        color: '#D4AF37',
                      }}
                    >
                      Add
                    </button>
                  </div>
                ) : null}
              </div>
              <label className="flex items-center gap-2 text-sm cursor-pointer" style={{ color: isLight ? '#374151' : '#d1d5db' }}>
                <input
                  type="checkbox"
                  checked={form.exibir}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, exibir: e.target.checked }))
                  }
                />
                Exibir ao clicar na logo
              </label>
              <button
                type="button"
                onClick={() => void salvar()}
                disabled={saving}
                className="btn-gold flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm"
              >
                {saving ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Save size={15} />
                )}
                Salvar Sobre
              </button>
            </>
          ) : (
            <p className="text-xs" style={{ color: '#888' }}>
              Somente sócio fundador/admin pode editar. Você pode ver a prévia ao lado.
            </p>
          )}
        </div>

        <div>
          <p className="text-[11px] mb-2" style={{ color: '#666' }}>
            Pré-visualização
          </p>
          <SobreEscritorioCard dados={preview} isLight={isLight} embedded />
        </div>
      </div>
    </div>
  )
}

/** Helper para montar contato a partir de offices (colunas já existentes). */
export function contatoPreviewDeOffice(o: {
  nome?: string | null
  logo_url?: string | null
  telefone?: string | null
  email_comercial?: string | null
  logradouro?: string | null
  numero?: string | null
  complemento?: string | null
  bairro?: string | null
  cidade?: string | null
  uf?: string | null
  cep?: string | null
}): ContatoPreview {
  return {
    nome: String(o.nome || 'Escritório'),
    logoUrl: o.logo_url,
    telefone: o.telefone,
    email: o.email_comercial,
    endereco: formatarEnderecoSobre({
      logradouro: o.logradouro,
      numero: o.numero,
      complemento: o.complemento,
      bairro: o.bairro,
      cidade: o.cidade,
      uf: o.uf,
      cep: o.cep,
    }),
  }
}
