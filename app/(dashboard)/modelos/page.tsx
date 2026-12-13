'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { motion } from 'framer-motion'
import Link from 'next/link'
import {
  BookTemplate,
  Copy,
  Edit2,
  Eye,
  FileText,
  Loader2,
  Plus,
  Shield,
  Trash2,
  Briefcase,
  Scale,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import {
  listarModelosEscritorio,
  listarModelosUnificados,
  duplicarModelo,
  excluirModeloEscritorio,
  TIPOS_MODELO,
  rotuloTipoModelo,
  type ModeloListagem,
  type TipoModeloDocumento,
} from '@/lib/modelos'
import { MeusModelosSection } from '@/components/modelos/MeusModelosSection'
import { FilaCorrecaoPainel } from '@/components/modelos/FilaCorrecaoPainel'
import { DetalhesTecnicos } from '@/components/ui/DetalhesTecnicos'
import { useProfile } from '@/components/providers/ProfileProvider'
import { isAdminConteudoLawyer } from '@/lib/auth/admin-conteudo'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

const ICONE_TIPO: Record<TipoModeloDocumento, typeof FileText> = {
  peticao: Scale,
  contrato_servicos: Briefcase,
  contrato_honorarios: FileText,
}

function ModelosRouteRedirect() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  useEffect(() => {
    if (pathname !== '/modelos') return
    const q = new URLSearchParams(searchParams.toString())
    q.set('tab', 'meus-modelos')
    router.replace(`/gerar-peca?${q.toString()}`)
  }, [pathname, router, searchParams])
  return (
    <div className="min-h-[40vh] flex items-center justify-center">
      <div
        className="w-8 h-8 rounded-full border-2 animate-spin"
        style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
      />
    </div>
  )
}

export default function ModelosPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[40vh] flex items-center justify-center">
          <div
            className="w-8 h-8 rounded-full border-2 animate-spin"
            style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
          />
        </div>
      }
    >
      <ModelosRouteRedirect />
    </Suspense>
  )
}

export function ModelosPageContent({ embedded = false }: { embedded?: boolean }) {
  const { profile } = useProfile()
  const verTecnicos = isAdminConteudoLawyer(profile)
  const [isLight, setIsLight] = useState(false)
  const [lawyerId, setLawyerId] = useState('')
  const [autorNome, setAutorNome] = useState<string | null>(null)
  const [itens, setItens] = useState<ModeloListagem[]>([])
  const [loading, setLoading] = useState(true)
  const [filtro, setFiltro] = useState<TipoModeloDocumento | 'todos'>('todos')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [toast, setToast] = useState('')

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  async function carregar(uid?: string) {
    const id = uid || lawyerId
    if (!id) return
    setLoading(true)
    const { data } = await listarModelosEscritorio(supabase, id)
    setItens(listarModelosUnificados(data))
    setLoading(false)
  }

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return
      setLawyerId(user.id)
      const { data: lawyer } = await supabase.from('lawyers').select('name').eq('id', user.id).maybeSingle()
      setAutorNome(lawyer?.name || null)
      await carregar(user.id)
    }
    init()
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2800)
    return () => clearTimeout(t)
  }, [toast])

  const filtrados = useMemo(
    () => (filtro === 'todos' ? itens : itens.filter((i) => i.tipo === filtro)),
    [itens, filtro]
  )

  async function handleDuplicar(m: ModeloListagem) {
    if (!lawyerId) return
    setBusyId(m.id)
    const { data, error } = await duplicarModelo(supabase, lawyerId, m)
    setBusyId(null)
    if (error || !data) {
      setToast(error || 'Não foi possível duplicar.')
      return
    }
    setToast('Cópia criada no escritório.')
    await carregar()
  }

  async function handleExcluir(m: ModeloListagem) {
    if (m.protegido) return
    if (!confirm(`Excluir o modelo "${m.nome}"? Esta ação não apaga o padrão do sistema.`)) return
    setBusyId(m.id)
    const { error } = await excluirModeloEscritorio(supabase, lawyerId, m.id)
    setBusyId(null)
    if (error) {
      setToast(error)
      return
    }
    setToast('Modelo excluído.')
    setItens((prev) => prev.filter((x) => x.id !== m.id))
  }

  const corTexto = isLight ? '#1E1E1E' : '#fff'
  const corSec = isLight ? '#5E5E5E' : '#9ca3af'

  const inner = (
    <>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>

        <MeusModelosSection isLight={isLight} lawyerId={lawyerId} autorNome={autorNome} />

        <section className="mt-8 mb-10" id="fila-correcao-modelos">
          <DetalhesTecnicos forcarAberto={verTecnicos} isLight={isLight}>
            <FilaCorrecaoPainel
              escopo="escritorio"
              isLight={isLight}
              titulo={
                verTecnicos
                  ? 'Fila de correção — modelos do escritório'
                  : 'Sugestões de revisão de modelos'
              }
            />
          </DetalhesTecnicos>
        </section>

        <h2 className="text-lg font-bold mb-3 mt-2" style={{ color: corTexto }}>
          Modelos de documento (texto)
        </h2>

        <div className="flex flex-wrap gap-2 mb-5">
          <button
            type="button"
            onClick={() => setFiltro('todos')}
            className="text-xs px-3 py-1.5 rounded-full font-medium"
            style={{
              background: filtro === 'todos' ? 'rgba(212,175,55,0.14)' : isLight ? '#F3F3F3' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${filtro === 'todos' ? 'rgba(212,175,55,0.4)' : isLight ? '#EDEDED' : 'rgba(255,255,255,0.07)'}`,
              color: filtro === 'todos' ? '#D4AF37' : corSec,
            }}
          >
            Todos ({itens.length})
          </button>
          {TIPOS_MODELO.map((t) => {
            const n = itens.filter((i) => i.tipo === t.id).length
            const ativo = filtro === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFiltro(t.id)}
                className="text-xs px-3 py-1.5 rounded-full font-medium"
                style={{
                  background: ativo ? 'rgba(212,175,55,0.14)' : isLight ? '#F3F3F3' : 'rgba(255,255,255,0.04)',
                  border: `1px solid ${ativo ? 'rgba(212,175,55,0.4)' : isLight ? '#EDEDED' : 'rgba(255,255,255,0.07)'}`,
                  color: ativo ? '#D4AF37' : corSec,
                }}
              >
                {t.rotulo} ({n})
              </button>
            )
          })}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="animate-spin" size={24} color="#D4AF37" />
          </div>
        ) : (
          <div
            className="grid gap-3 w-full min-w-0"
            style={{
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))',
            }}
          >
            {filtrados.map((m) => {
              const Icon = ICONE_TIPO[m.tipo] || FileText
              const busy = busyId === m.id
              return (
                <GlassCard
                  key={m.id}
                  intensity={0.35}
                  className="min-w-0 w-full"
                  style={{ padding: 20, overflow: 'visible' }}
                  contentClassName="min-w-0 w-full"
                >
                  <div className="flex flex-col gap-3 min-w-0 w-full">
                    <div className="flex items-start gap-3 min-w-0 w-full">
                      <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ background: 'rgba(212,175,55,0.12)' }}
                      >
                        <Icon size={18} color="#D4AF37" />
                      </div>
                      <div className="min-w-0 flex-1 w-full">
                        <div className="flex items-center gap-2 flex-wrap mb-1 min-w-0">
                          <h3
                            className="font-bold min-w-0 w-full sm:w-auto"
                            style={{
                              color: corTexto,
                              overflowWrap: 'anywhere',
                              wordBreak: 'normal',
                              whiteSpace: 'normal',
                            }}
                          >
                            {m.nome}
                          </h3>
                          {m.protegido ? (
                            <span
                              className="text-[10px] px-2 py-0.5 rounded-full font-bold inline-flex items-center gap-1"
                              style={{ background: 'rgba(212,175,55,0.12)', color: '#D4AF37' }}
                            >
                              <Shield size={10} /> Padrão
                            </span>
                          ) : (
                            <span
                              className="text-[10px] px-2 py-0.5 rounded-full font-bold"
                              style={{ background: 'rgba(34,197,94,0.12)', color: '#22C55E' }}
                            >
                              Personalizado
                            </span>
                          )}
                          <span
                            className="text-[10px] px-2 py-0.5 rounded-full"
                            style={{
                              background: isLight ? '#F3F3F3' : 'rgba(255,255,255,0.06)',
                              color: corSec,
                            }}
                          >
                            {rotuloTipoModelo(m.tipo)}
                          </span>
                        </div>
                        <p
                          className="text-xs line-clamp-2 w-full min-w-0"
                          style={{
                            color: corSec,
                            overflowWrap: 'anywhere',
                            whiteSpace: 'normal',
                          }}
                        >
                          {m.descricao || m.conteudo.slice(0, 160).replace(/\s+/g, ' ') + '…'}
                        </p>
                        <p className="text-[10px] mt-1" style={{ color: '#777' }}>
                          {m.atualizadoEm
                            ? `Última edição: ${new Date(m.atualizadoEm).toLocaleString('pt-BR')}`
                            : 'Modelo padrão do sistema'}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0 w-full">
                      <Link
                        href={`/modelos/${encodeURIComponent(m.id)}?ver=1`}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5"
                        style={{ border: '1px solid rgba(255,255,255,0.1)', color: corSec }}
                        title="Visualizar"
                      >
                        <Eye size={12} /> Visualizar
                      </Link>
                      <Link
                        href={`/modelos/${encodeURIComponent(m.id)}`}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5"
                        style={{ border: '1px solid rgba(212,175,55,0.35)', color: '#D4AF37' }}
                        title={m.protegido ? 'Editar cria cópia automática' : 'Editar'}
                      >
                        <Edit2 size={12} /> Editar
                      </Link>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDuplicar(m)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                        style={{ border: '1px solid rgba(255,255,255,0.1)', color: corSec }}
                        title="Duplicar"
                      >
                        {busy ? <Loader2 size={12} className="animate-spin" /> : <Copy size={12} />}
                        Duplicar
                      </button>
                      {!m.protegido && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleExcluir(m)}
                          className="p-1.5 rounded-lg disabled:opacity-50"
                          style={{ color: '#EF4444' }}
                          title="Excluir"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </GlassCard>
              )
            })}
            {filtrados.length === 0 && (
              <div className="text-center py-16" style={{ color: corSec }}>
                Nenhum modelo neste filtro.
              </div>
            )}
          </div>
        )}
      </motion.div>

      {toast && (
        <div
          className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl text-xs font-medium"
          style={{
            background: 'rgba(40,30,10,0.96)',
            border: '1px solid rgba(212,175,55,0.45)',
            color: '#F0D060',
          }}
        >
          {toast}
        </div>
      )}
    </>
  )

  if (embedded) return inner

  return (
    <PageContainer
      title={<PageTitle icon={BookTemplate} lead="Modelos" accent="de documento" iconSize={28} />}
      subtitle="Modelos do escritório e padrões do sistema para petições e contratos."
      actions={
        <Link
          href="/modelos/novo"
          className="btn-gold inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold"
        >
          <Plus size={16} /> Novo modelo texto
        </Link>
      }
    >
      {inner}
    </PageContainer>
  )
}
