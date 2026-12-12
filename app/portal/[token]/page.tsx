'use client'

import { use, useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import {
  CheckCircle2,
  Circle,
  FileText,
  Loader2,
  MessageSquare,
  Shield,
  Upload,
} from 'lucide-react'
import { comprimirImagemNoNavegador } from '@/lib/armazenamento/compressao'

type Branding = {
  nome: string | null
  cpf_mascarado: string | null
  tem_cpf: boolean
  tem_nascimento: boolean
  escritorio_nome: string | null
  escritorio_logo_url: string | null
  advogado_nome: string | null
}

type ChecklistItem = {
  id: string
  titulo: string
  descricao: string | null
  obrigatorio: boolean
  status: string
  uploads: Array<{ id: string; nome: string; created_at: string }>
}

type Etapa = {
  id: string
  chave: string
  titulo: string
  ordem: number
  status: string
}

type Recado = {
  id: string
  texto: string
  created_at: string
}

type Estado =
  | { fase: 'carregando' }
  | { fase: 'indisponivel' }
  | {
      fase: 'identidade'
      branding: Branding
      expires_at: string | null
    }
  | {
      fase: 'lgpd'
      branding: Branding
      lgpd_texto: string
      expires_at: string | null
    }
  | {
      fase: 'portal'
      branding: Branding
      expires_at: string | null
      checklist: ChecklistItem[]
      etapas: Etapa[]
      recados: Recado[]
      progresso: { total: number; enviados: number }
    }

const GOLD = '#D4AF37'

export default function PortalClientePage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = use(params)
  const [estado, setEstado] = useState<Estado>({ fase: 'carregando' })
  const [cpf4, setCpf4] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [uploadingId, setUploadingId] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const itemAlvoRef = useRef<string | null>(null)

  const carregar = useCallback(async (t: string) => {
    setErro(null)
    try {
      const res = await fetch(`/api/portal/${encodeURIComponent(t)}`, {
        cache: 'no-store',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.error) {
        setEstado({ fase: 'indisponivel' })
        return
      }
      const branding = (data.branding || {}) as Branding
      if (data.precisa_identidade) {
        setEstado({
          fase: 'identidade',
          branding,
          expires_at: data.expires_at || null,
        })
        return
      }
      if (data.precisa_lgpd) {
        setEstado({
          fase: 'lgpd',
          branding,
          lgpd_texto: data.lgpd_texto || '',
          expires_at: data.expires_at || null,
        })
        return
      }
      setEstado({
        fase: 'portal',
        branding,
        expires_at: data.expires_at || null,
        checklist: Array.isArray(data.checklist) ? data.checklist : [],
        etapas: Array.isArray(data.etapas) ? data.etapas : [],
        recados: Array.isArray(data.recados) ? data.recados : [],
        progresso: data.progresso || { total: 0, enviados: 0 },
      })
    } catch {
      setEstado({ fase: 'indisponivel' })
    }
  }, [])

  useEffect(() => {
    if (token) void carregar(token)
  }, [token, carregar])

  async function confirmarIdentidade() {
    if (!token || enviando) return
    setEnviando(true)
    setErro(null)
    try {
      const res = await fetch(
        `/api/portal/${encodeURIComponent(token)}/identidade`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            cpf4: cpf4 || undefined,
            birth_date: birthDate || undefined,
          }),
        },
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErro(data.message || 'Não foi possível confirmar. Confira os dados.')
        return
      }
      await carregar(token)
    } catch {
      setErro('Falha de rede. Tente novamente.')
    } finally {
      setEnviando(false)
    }
  }

  async function aceitarLgpd() {
    if (!token || enviando) return
    setEnviando(true)
    setErro(null)
    try {
      const res = await fetch(`/api/portal/${encodeURIComponent(token)}/lgpd`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aceitar: true }),
      })
      if (!res.ok) {
        setErro('Não foi possível registrar o aceite.')
        return
      }
      await carregar(token)
    } catch {
      setErro('Falha de rede. Tente novamente.')
    } finally {
      setEnviando(false)
    }
  }

  function pedirUpload(itemId: string) {
    itemAlvoRef.current = itemId
    fileRef.current?.click()
  }

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    const itemId = itemAlvoRef.current
    if (!file || !itemId || !token) return

    setUploadingId(itemId)
    setErro(null)
    try {
      let toSend = file
      if (file.type.startsWith('image/')) {
        toSend = await comprimirImagemNoNavegador(file)
      }
      const fd = new FormData()
      fd.append('file', toSend)
      fd.append('checklist_item_id', itemId)
      const res = await fetch(
        `/api/portal/${encodeURIComponent(token)}/upload`,
        { method: 'POST', body: fd },
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErro(data.message || 'Não foi possível enviar o arquivo.')
        return
      }
      await carregar(token)
    } catch {
      setErro('Falha de rede no envio.')
    } finally {
      setUploadingId(null)
    }
  }

  async function abrirArquivo(uploadId: string) {
    if (!token) return
    try {
      const res = await fetch(
        `/api/portal/${encodeURIComponent(token)}/arquivo?upload_id=${encodeURIComponent(uploadId)}`,
        { cache: 'no-store' },
      )
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.url) {
        window.open(data.url, '_blank', 'noopener,noreferrer')
      }
    } catch {
      /* silencioso */
    }
  }

  const branding =
    estado.fase === 'identidade' ||
    estado.fase === 'lgpd' ||
    estado.fase === 'portal'
      ? estado.branding
      : null

  return (
    <div className="min-h-screen" style={{ background: '#050505', color: '#fff' }}>
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -10%, rgba(212,175,55,0.12) 0%, transparent 55%)',
        }}
      />

      <header
        className="relative z-10 px-4 pt-6 pb-4 flex items-center gap-3 max-w-lg mx-auto"
      >
        {branding?.escritorio_logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={branding.escritorio_logo_url}
            alt={branding.escritorio_nome || 'Escritório'}
            className="w-12 h-12 rounded-xl object-contain bg-white/5"
          />
        ) : (
          <Image src="/logo.png" alt="Marple" width={40} height={40} className="object-contain" />
        )}
        <div className="min-w-0">
          <div className="font-bold text-sm truncate" style={{ color: GOLD }}>
            {branding?.escritorio_nome || 'Portal do cliente'}
          </div>
          <div className="text-xs text-white/50 truncate">
            {branding?.nome ? `Olá, ${branding.nome}` : 'Acompanhe seu caso'}
          </div>
        </div>
      </header>

      <main className="relative z-10 px-4 pb-16 max-w-lg mx-auto">
        {estado.fase === 'carregando' && (
          <div className="flex flex-col items-center py-20 gap-3 text-white/50">
            <Loader2 className="animate-spin" style={{ color: GOLD }} />
            <p className="text-sm">Carregando…</p>
          </div>
        )}

        {estado.fase === 'indisponivel' && (
          <div className="rounded-2xl p-6 text-center mt-8" style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
            <Shield className="mx-auto mb-3" color={GOLD} />
            <h1 className="font-bold text-lg mb-2">Link indisponível</h1>
            <p className="text-sm text-white/60 leading-relaxed">
              Este link expirou, foi revogado ou é inválido. Peça um novo link ao seu escritório.
            </p>
          </div>
        )}

        {estado.fase === 'identidade' && (
          <section className="rounded-2xl p-5 mt-4 space-y-4" style={{ border: `1px solid rgba(212,175,55,0.25)`, background: 'rgba(255,255,255,0.03)' }}>
            <h1 className="font-bold text-lg">Confirme quem é você</h1>
            <p className="text-sm text-white/60 leading-relaxed">
              Para proteger seus dados, informe {estado.branding.tem_cpf ? 'os 4 últimos dígitos do CPF' : ''}
              {estado.branding.tem_cpf && estado.branding.tem_nascimento ? ' ou ' : ''}
              {estado.branding.tem_nascimento ? 'sua data de nascimento' : ''}.
            </p>
            {estado.branding.tem_cpf && (
              <label className="block text-sm">
                <span className="text-white/50 text-xs">Últimos 4 dígitos do CPF</span>
                <input
                  inputMode="numeric"
                  maxLength={4}
                  value={cpf4}
                  onChange={(e) => setCpf4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="mt-1 w-full rounded-xl px-3 py-3 text-base bg-black/40 border border-white/10"
                  placeholder="••••"
                  autoComplete="off"
                />
              </label>
            )}
            {estado.branding.tem_nascimento && (
              <label className="block text-sm">
                <span className="text-white/50 text-xs">Data de nascimento</span>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="mt-1 w-full rounded-xl px-3 py-3 text-base bg-black/40 border border-white/10"
                />
              </label>
            )}
            {erro && <p className="text-sm text-red-300">{erro}</p>}
            <button
              type="button"
              disabled={enviando}
              onClick={() => void confirmarIdentidade()}
              className="w-full py-3.5 rounded-xl font-bold text-sm disabled:opacity-50"
              style={{ background: `linear-gradient(135deg, ${GOLD}, #F0D060)`, color: '#000' }}
            >
              {enviando ? 'Confirmando…' : 'Continuar'}
            </button>
          </section>
        )}

        {estado.fase === 'lgpd' && (
          <section className="rounded-2xl p-5 mt-4 space-y-4" style={{ border: `1px solid rgba(212,175,55,0.25)`, background: 'rgba(255,255,255,0.03)' }}>
            <div className="flex items-center gap-2">
              <Shield size={18} color={GOLD} />
              <h1 className="font-bold text-lg">Proteção dos seus dados</h1>
            </div>
            <p className="text-sm text-white/70 leading-relaxed">{estado.lgpd_texto}</p>
            {erro && <p className="text-sm text-red-300">{erro}</p>}
            <button
              type="button"
              disabled={enviando}
              onClick={() => void aceitarLgpd()}
              className="w-full py-3.5 rounded-xl font-bold text-sm disabled:opacity-50"
              style={{ background: `linear-gradient(135deg, ${GOLD}, #F0D060)`, color: '#000' }}
            >
              {enviando ? 'Registrando…' : 'Li e aceito'}
            </button>
          </section>
        )}

        {estado.fase === 'portal' && (
          <div className="space-y-6 mt-2">
            {estado.recados.length > 0 && (
              <section>
                <h2 className="text-xs uppercase tracking-wider text-white/40 mb-2 flex items-center gap-1.5">
                  <MessageSquare size={12} /> Recados do escritório
                </h2>
                <ul className="space-y-2">
                  {estado.recados.map((r) => (
                    <li
                      key={r.id}
                      className="rounded-xl px-3 py-3 text-sm leading-relaxed"
                      style={{ background: 'rgba(212,175,55,0.08)', border: '1px solid rgba(212,175,55,0.2)' }}
                    >
                      {r.texto}
                      <div className="text-[10px] text-white/40 mt-1">
                        {new Date(r.created_at).toLocaleString('pt-BR')}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <h2 className="text-xs uppercase tracking-wider text-white/40 mb-3">
                Andamento do caso
              </h2>
              <ol className="space-y-0">
                {estado.etapas.map((e, i) => {
                  const done = e.status === 'concluida'
                  const atual = e.status === 'atual'
                  return (
                    <li key={e.id} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        {done ? (
                          <CheckCircle2 size={18} color="#22C55E" />
                        ) : atual ? (
                          <Circle size={18} color={GOLD} fill="rgba(212,175,55,0.3)" />
                        ) : (
                          <Circle size={18} color="#444" />
                        )}
                        {i < estado.etapas.length - 1 && (
                          <div className="w-px flex-1 min-h-[20px]" style={{ background: done ? '#22C55E55' : '#333' }} />
                        )}
                      </div>
                      <div className={`pb-4 text-sm ${atual ? 'font-bold' : ''} ${done ? 'text-white/50' : ''}`} style={atual ? { color: GOLD } : undefined}>
                        {e.titulo}
                        {atual && <span className="ml-2 text-[10px] font-normal text-white/40">agora</span>}
                      </div>
                    </li>
                  )
                })}
              </ol>
            </section>

            <section>
              <div className="flex items-end justify-between mb-3">
                <h2 className="text-xs uppercase tracking-wider text-white/40">
                  Documentos necessários
                </h2>
                <span className="text-xs" style={{ color: GOLD }}>
                  {estado.progresso.enviados}/{estado.progresso.total}
                </span>
              </div>
              <ul className="space-y-3">
                {estado.checklist.map((item) => {
                  const ok =
                    item.status === 'enviado' ||
                    item.status === 'aprovado' ||
                    item.uploads.length > 0
                  return (
                    <li
                      key={item.id}
                      className="rounded-2xl p-4"
                      style={{
                        background: 'rgba(255,255,255,0.03)',
                        border: `1px solid ${ok ? 'rgba(34,197,94,0.3)' : 'rgba(255,255,255,0.08)'}`,
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-sm flex items-center gap-2">
                            {ok ? (
                              <CheckCircle2 size={16} color="#22C55E" className="shrink-0" />
                            ) : (
                              <FileText size={16} color={GOLD} className="shrink-0" />
                            )}
                            <span>{item.titulo}</span>
                          </div>
                          {item.descricao && (
                            <p className="text-xs text-white/45 mt-1 ml-6">{item.descricao}</p>
                          )}
                          {item.uploads.length > 0 && (
                            <ul className="mt-2 ml-6 space-y-1">
                              {item.uploads.map((u) => (
                                <li key={u.id}>
                                  <button
                                    type="button"
                                    onClick={() => void abrirArquivo(u.id)}
                                    className="text-xs underline text-white/50 hover:text-white/80"
                                  >
                                    {u.nome}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={uploadingId === item.id}
                          onClick={() => pedirUpload(item.id)}
                          className="shrink-0 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 disabled:opacity-50"
                          style={{
                            background: ok ? 'rgba(255,255,255,0.06)' : `linear-gradient(135deg, ${GOLD}, #F0D060)`,
                            color: ok ? '#ccc' : '#000',
                          }}
                        >
                          {uploadingId === item.id ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <Upload size={13} />
                          )}
                          {ok ? 'Enviar outro' : 'Enviar'}
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
              {erro && <p className="text-sm text-red-300 mt-3">{erro}</p>}
              <p className="text-[11px] text-white/35 mt-3 leading-relaxed">
                Tire uma foto nítida ou envie PDF. Fotos são comprimidas automaticamente.
              </p>
            </section>

            {estado.expires_at && (
              <p className="text-[10px] text-center text-white/30 pt-4">
                Link válido até {new Date(estado.expires_at).toLocaleDateString('pt-BR')}
              </p>
            )}
          </div>
        )}
      </main>

      <input
        ref={fileRef}
        type="file"
        accept="image/*,application/pdf,.pdf"
        capture="environment"
        className="hidden"
        onChange={(e) => void onFileChange(e)}
      />

      <footer className="relative z-10 text-center pb-6 text-[10px] text-white/25">
        Feito com <span style={{ color: GOLD }}>Marple</span>
      </footer>
    </div>
  )
}
