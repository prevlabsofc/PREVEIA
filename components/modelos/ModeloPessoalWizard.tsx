'use client'

/**
 * Fluxo: upload DOCX/PDF → variáveis → lado a lado → revisão IA → aprovar/salvar.
 * A IA NUNCA corrige sozinha: só após botões explícitos do advogado.
 */

import { useEscapeKey } from '@/lib/use-escape-key'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  Check,
  FileUp,
  Loader2,
  Lock,
  Users,
  X,
} from 'lucide-react'
import type {
  ItemRevisaoModelo,
  VariavelModeloPessoal,
  VisibilidadeModeloPessoal,
} from '@/lib/modelos-pessoais/client'
import {
  AVISO_PDF_ESCANEADO,
  AVISO_PDF_FIDELIDADE,
  rotuloAutorModelo,
} from '@/lib/modelos-pessoais/client'
import { RevisaoModeloCard } from '@/components/modelos/RevisaoModeloCard'
import { AvisoClonagemInfo } from '@/components/modelos/AvisoClonagemInfo'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type Passo = 'upload' | 'variaveis' | 'ladoalado' | 'revisao'

type Props = {
  open: boolean
  onClose: () => void
  isLight?: boolean
  autorNome?: string | null
  onSalvo?: (modeloId: string) => void
  /** Prefill a partir do chat (arquivo já escolhido). */
  arquivoInicial?: File | null
}

export function ModeloPessoalWizard({
  open,
  onClose,
  isLight = false,
  autorNome,
  onSalvo,
  arquivoInicial = null,
}: Props) {
  useEscapeKey(open, onClose)

  const inputRef = useRef<HTMLInputElement>(null)
  const [passo, setPasso] = useState<Passo>('upload')
  const [file, setFile] = useState<File | null>(null)
  const iniciouArquivo = useRef(false)
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState('')
  const [avisoPdf, setAvisoPdf] = useState(false)
  const [nome, setNome] = useState('')
  const [variaveis, setVariaveis] = useState<VariavelModeloPessoal[]>([])
  const [previewOriginal, setPreviewOriginal] = useState('')
  const [previewClone, setPreviewClone] = useState('')
  const [originalBase64, setOriginalBase64] = useState<string | null>(null)
  const [templateBase64, setTemplateBase64] = useState<string | null>(null)
  const [mime, setMime] = useState('')
  const [visibilidade, setVisibilidade] = useState<VisibilidadeModeloPessoal>('privado')
  const [aceitoPdf, setAceitoPdf] = useState(false)
  const [avisoOcr, setAvisoOcr] = useState(false)

  const [revisaoLoading, setRevisaoLoading] = useState(false)
  const [revisaoId, setRevisaoId] = useState<string | null>(null)
  const [itensRevisao, setItensRevisao] = useState<ItemRevisaoModelo[]>([])
  const [semProblemas, setSemProblemas] = useState(false)
  const [msgVazia, setMsgVazia] = useState<string | null>(null)
  const [revisaoConcluida, setRevisaoConcluida] = useState(false)

  const corTexto = isLight ? '#1E1E1E' : '#fff'
  const corSec = isLight ? '#5E5E5E' : '#9ca3af'
  const painelBg = isLight ? '#F7F7F7' : 'rgba(0,0,0,0.35)'
  const borda = isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.08)'

  function reset() {
    setPasso('upload')
    setFile(null)
    setBusy(false)
    setErro('')
    setAvisoPdf(false)
    setNome('')
    setVariaveis([])
    setPreviewOriginal('')
    setPreviewClone('')
    setOriginalBase64(null)
    setTemplateBase64(null)
    setMime('')
    setVisibilidade('privado')
    setAceitoPdf(false)
    setAvisoOcr(false)
    iniciouArquivo.current = false
    setRevisaoLoading(false)
    setRevisaoId(null)
    setItensRevisao([])
    setSemProblemas(false)
    setMsgVazia(null)
    setRevisaoConcluida(false)
  }

  useEffect(() => {
    if (!open) {
      iniciouArquivo.current = false
      return
    }
    if (arquivoInicial && !iniciouArquivo.current) {
      iniciouArquivo.current = true
      void onEscolherArquivo(arquivoInicial)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, arquivoInicial])

  async function tokenAuth(): Promise<string> {
    const { data: { session } } = await supabase.auth.getSession()
    const token = session?.access_token
    if (!token) throw new Error('Sessão expirada')
    return token
  }

  async function clonar(arquivo: File, vars?: VariavelModeloPessoal[]) {
    setBusy(true)
    setErro('')
    try {
      const token = await tokenAuth()

      const fd = new FormData()
      fd.append('file', arquivo)
      fd.append('nomeArquivo', arquivo.name)
      fd.append('nome', nome || arquivo.name.replace(/\.(docx|pdf)$/i, ''))
      if (vars?.length) fd.append('variaveis', JSON.stringify(vars))

      const res = await fetch('/api/modelos-pessoais/clonar', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Falha na clonagem')

      setAvisoPdf(Boolean(json.avisoPdf))
      setAvisoOcr(Boolean(json.pdfEscaneado || json.avisoOcr))
      setVariaveis(
        (json.variaveis || []).map((v: VariavelModeloPessoal) => ({
          ...v,
          variavel: v.variavel !== false,
        })),
      )
      setPreviewOriginal(json.previewOriginal || '')
      setPreviewClone(json.previewClone || '')
      setOriginalBase64(json.originalBase64 || null)
      setTemplateBase64(json.templateBase64 || null)
      setMime(json.mime || arquivo.type)
      if (!nome) setNome(json.nome || arquivo.name.replace(/\.(docx|pdf)$/i, ''))
      setPasso(vars?.length ? 'ladoalado' : 'variaveis')
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Erro ao clonar')
    } finally {
      setBusy(false)
    }
  }

  async function onEscolherArquivo(f: File | null) {
    if (!f) return
    const lower = f.name.toLowerCase()
    if (!lower.endsWith('.docx') && !lower.endsWith('.pdf')) {
      setErro('Envie Word (.docx) ou PDF.')
      return
    }
    setFile(f)
    setAceitoPdf(false)
    if (lower.endsWith('.pdf')) {
      setAvisoPdf(true)
      setErro('')
      return
    }
    await clonar(f)
  }

  async function confirmarPdfEClonar() {
    if (!file) return
    setAceitoPdf(true)
    await clonar(file)
  }

  async function aplicarVariaveisEVer() {
    if (!file) return
    await clonar(file, variaveis)
  }

  async function iniciarRevisao() {
    setPasso('revisao')
    setRevisaoLoading(true)
    setErro('')
    setRevisaoConcluida(false)
    setItensRevisao([])
    setSemProblemas(false)
    setMsgVazia(null)
    try {
      const token = await tokenAuth()
      const texto = previewClone || previewOriginal
      const res = await fetch('/api/modelos-pessoais/revisar', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          texto,
          nome,
          origem: 'upload',
          persistir: true,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || json.message || 'Falha na revisão')

      setRevisaoId(json.revisaoId || null)
      setItensRevisao(json.itens || [])
      setSemProblemas(Boolean(json.semProblemas))
      setMsgVazia(json.mensagemVazia || null)
      if (json.semProblemas || !(json.itens || []).length) {
        setRevisaoConcluida(true)
      }
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Erro ao revisar')
      // Não bloqueia o save: permite manter como está se a revisão falhar
      setRevisaoConcluida(true)
      setSemProblemas(true)
      setMsgVazia('Não foi possível revisar agora — você pode salvar mesmo assim.')
    } finally {
      setRevisaoLoading(false)
    }
  }

  async function aplicarCorrecoesLocais(ids: string[]) {
    const alvo = itensRevisao.filter((i) => ids.includes(i.id) && i.status === 'pendente')
    if (!alvo.length) return

    setBusy(true)
    setErro('')
    try {
      const token = await tokenAuth()
      const res = await fetch('/api/modelos-pessoais/aplicar-correcoes', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          revisaoId,
          texto: previewClone,
          templateBase64,
          correcoes: alvo.map((i) => ({
            id: i.id,
            trecho: i.trecho,
            sugestao: i.sugestao,
            status: 'corrigido',
          })),
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Falha ao aplicar correções')

      if (json.previewClone) setPreviewClone(json.previewClone)
      if (json.templateBase64) setTemplateBase64(json.templateBase64)

      setItensRevisao((prev) => {
        const next = prev.map((i) =>
          ids.includes(i.id)
            ? {
                ...i,
                status: 'corrigido' as const,
                aprovado_em: new Date().toISOString(),
              }
            : i,
        )
        setRevisaoConcluida(next.every((i) => i.status !== 'pendente'))
        return next
      })
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Erro ao corrigir')
    } finally {
      setBusy(false)
    }
  }

  async function ignorarItens(ids: string[]) {
    setItensRevisao((prev) => {
      const next = prev.map((i) =>
        ids.includes(i.id)
          ? { ...i, status: 'ignorado' as const, aprovado_em: new Date().toISOString() }
          : i,
      )
      setRevisaoConcluida(next.every((i) => i.status !== 'pendente'))
      return next
    })
    if (revisaoId) {
      try {
        const token = await tokenAuth()
        await fetch('/api/modelos-pessoais/aplicar-correcoes', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            revisaoId,
            texto: previewClone,
            correcoes: [],
            ignorados: ids,
          }),
        })
      } catch {
        /* auditoria best-effort */
      }
    }
  }

  function manterComoEsta() {
    const pendentes = itensRevisao.filter((i) => i.status === 'pendente').map((i) => i.id)
    if (pendentes.length) void ignorarItens(pendentes)
    else setRevisaoConcluida(true)
  }

  async function salvarAprovado() {
    if (!originalBase64) {
      setErro('Clone inválido — envie o arquivo novamente.')
      return
    }
    setBusy(true)
    setErro('')
    try {
      const token = await tokenAuth()

      const res = await fetch('/api/modelos-pessoais', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          nome,
          visibilidade,
          variaveis,
          originalBase64,
          templateBase64,
          nomeArquivo: file?.name,
          mime,
          previewOriginal,
          previewClone,
          avisoPdf,
          aprovar: true,
          reclonar: false,
          revisaoId,
          revisaoDecisoes: itensRevisao
            .filter((i) => i.status !== 'pendente')
            .map((i) => ({ id: i.id, status: i.status })),
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Falha ao salvar')
      onSalvo?.(json.modelo?.id)
      reset()
      onClose()
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Erro ao salvar')
    } finally {
      setBusy(false)
    }
  }

  const tituloAutor = useMemo(() => rotuloAutorModelo(autorNome), [autorNome])
  const podeSalvar =
    revisaoConcluida ||
    semProblemas ||
    (itensRevisao.length > 0 && itensRevisao.every((i) => i.status !== 'pendente'))

  if (!open) return null

  return (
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
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-5xl max-h-[92vh] overflow-hidden rounded-2xl flex flex-col"
          style={{
            background: isLight ? '#fff' : '#141820',
            border: borda,
            boxShadow: '0 24px 80px rgba(0,0,0,0.45)',
          }}
        >
          <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)' }}>
            <div>
              <h2 className="font-bold text-lg" style={{ color: corTexto }}>
                Meu modelo · clonagem exata
              </h2>
              <p className="text-xs mt-0.5" style={{ color: corSec }}>
                {tituloAutor} · DOCX preferencial · variáveis {'{{assim}}'}
              </p>
            </div>
            <button type="button" onClick={() => { reset(); onClose() }} className="p-2 rounded-lg" style={{ color: corSec }}>
              <X size={18} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {erro && (
              <div className="text-sm px-3 py-2 rounded-xl" style={{ background: 'rgba(239,68,68,0.12)', color: '#f87171' }}>
                {erro}
              </div>
            )}

            {passo === 'upload' && (
              <div className="space-y-4">
                <AvisoClonagemInfo isLight={isLight} />
                <div
                  className="border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer"
                  style={{ borderColor: 'rgba(212,175,55,0.35)', background: painelBg }}
                  onClick={() => inputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    void onEscolherArquivo(e.dataTransfer.files?.[0] || null)
                  }}
                >
                  <FileUp className="mx-auto mb-3" size={32} color="#D4AF37" />
                  <p className="font-semibold" style={{ color: corTexto }}>
                    Arraste seu modelo de petição ou clique para enviar
                  </p>
                  <p className="text-xs mt-2" style={{ color: corSec }}>
                    Preferencial: Word (.docx). PDF aceito com aviso de fidelidade.
                  </p>
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="hidden"
                    onChange={(e) => void onEscolherArquivo(e.target.files?.[0] || null)}
                  />
                </div>

                {file && avisoPdf && !aceitoPdf && (
                  <div className="rounded-xl p-4 space-y-3" style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.35)' }}>
                    <div className="flex gap-2 items-start">
                      <AlertTriangle size={18} color="#F59E0B" className="mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-sm font-semibold" style={{ color: corTexto }}>
                          {AVISO_PDF_FIDELIDADE}
                        </p>
                        <p className="text-xs mt-1" style={{ color: corSec }}>
                          Arquivo: {file.name}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="btn-gold px-4 py-2 rounded-xl text-sm font-bold"
                        disabled={busy}
                        onClick={() => {
                          setFile(null)
                          setAvisoPdf(false)
                          inputRef.current?.click()
                        }}
                      >
                        Enviar DOCX
                      </button>
                      <button
                        type="button"
                        className="px-4 py-2 rounded-xl text-sm font-semibold"
                        style={{ border: '1px solid rgba(245,158,11,0.45)', color: '#F59E0B' }}
                        disabled={busy}
                        onClick={() => void confirmarPdfEClonar()}
                      >
                        {busy ? <Loader2 className="animate-spin inline" size={14} /> : null} Continuar com o PDF
                      </button>
                    </div>
                  </div>
                )}

                {busy && (
                  <div className="flex items-center gap-2 text-sm" style={{ color: '#D4AF37' }}>
                    <Loader2 className="animate-spin" size={16} /> Clonando e detectando variáveis…
                  </div>
                )}
              </div>
            )}

            {passo === 'variaveis' && (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-medium" style={{ color: corSec }}>Nome do modelo</label>
                  <input
                    className="w-full mt-1 px-3 py-2 rounded-xl text-sm"
                    style={{ background: painelBg, border: borda, color: corTexto }}
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                  />
                </div>
                <p className="text-sm font-semibold" style={{ color: corTexto }}>
                  Campos do modelo
                </p>
                <p className="text-sm" style={{ color: corSec }}>
                  Marque o que é variável (troca por cliente) ou texto fixo. Exemplo = trecho do original.
                </p>
                {avisoOcr && (
                  <p className="text-xs flex items-center gap-1" style={{ color: '#F59E0B' }}>
                    <AlertTriangle size={12} /> {AVISO_PDF_ESCANEADO}
                  </p>
                )}
                <div className="space-y-2 max-h-[50vh] overflow-y-auto">
                  {variaveis.map((v, idx) => (
                    <div key={`${v.chave}-${idx}`} className="grid grid-cols-1 md:grid-cols-4 gap-2 p-3 rounded-xl items-center" style={{ background: painelBg, border: borda }}>
                      <input
                        className="px-2 py-1.5 rounded-lg text-xs"
                        style={{ background: 'transparent', border: borda, color: corTexto }}
                        value={v.chave}
                        onChange={(e) => {
                          const next = [...variaveis]
                          next[idx] = { ...v, chave: e.target.value.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase() }
                          setVariaveis(next)
                        }}
                        placeholder="chave"
                      />
                      <input
                        className="px-2 py-1.5 rounded-lg text-xs"
                        style={{ background: 'transparent', border: borda, color: corTexto }}
                        value={v.rotulo}
                        onChange={(e) => {
                          const next = [...variaveis]
                          next[idx] = { ...v, rotulo: e.target.value }
                          setVariaveis(next)
                        }}
                        placeholder="rótulo"
                      />
                      <input
                        className="px-2 py-1.5 rounded-lg text-xs"
                        style={{ background: 'transparent', border: borda, color: corSec }}
                        value={v.valor_exemplo || ''}
                        onChange={(e) => {
                          const next = [...variaveis]
                          next[idx] = { ...v, valor_exemplo: e.target.value }
                          setVariaveis(next)
                        }}
                        placeholder="texto no original"
                      />
                      <label className="flex items-center gap-1.5 text-[11px]" style={{ color: corSec }}>
                        <input
                          type="checkbox"
                          checked={v.variavel !== false}
                          onChange={(e) => {
                            const next = [...variaveis]
                            next[idx] = { ...v, variavel: e.target.checked }
                            setVariaveis(next)
                          }}
                        />
                        Variável
                      </label>
                    </div>
                  ))}
                  {!variaveis.length && (
                    <p className="text-sm" style={{ color: corSec }}>Nenhuma variável detectada — você pode aprovar o clone sem marcadores.</p>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-gold px-5 py-2.5 rounded-xl text-sm font-bold"
                  disabled={busy}
                  onClick={() => void aplicarVariaveisEVer()}
                >
                  {busy ? <Loader2 className="animate-spin inline mr-2" size={14} /> : null}
                  Ver original × clone
                </button>
              </div>
            )}

            {passo === 'ladoalado' && (
              <div className="space-y-4">
                {avisoPdf && (
                  <div className="flex gap-2 text-xs p-3 rounded-xl" style={{ background: 'rgba(245,158,11,0.1)', color: '#F59E0B' }}>
                    <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
                    {AVISO_PDF_FIDELIDADE}
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-xl overflow-hidden" style={{ border: borda }}>
                    <div className="px-3 py-2 text-xs font-bold" style={{ background: painelBg, color: corSec }}>Original</div>
                    <pre className="p-3 text-[11px] whitespace-pre-wrap max-h-[42vh] overflow-y-auto" style={{ color: corTexto }}>
                      {previewOriginal || '—'}
                    </pre>
                  </div>
                  <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(212,175,55,0.35)' }}>
                    <div className="px-3 py-2 text-xs font-bold" style={{ background: 'rgba(212,175,55,0.1)', color: '#D4AF37' }}>Clone com {'{{variáveis}}'}</div>
                    <pre className="p-3 text-[11px] whitespace-pre-wrap max-h-[42vh] overflow-y-auto" style={{ color: corTexto }}>
                      {previewClone || '—'}
                    </pre>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs" style={{ color: corSec }}>Visibilidade:</span>
                  <button
                    type="button"
                    onClick={() => setVisibilidade('privado')}
                    className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full"
                    style={{
                      background: visibilidade === 'privado' ? 'rgba(212,175,55,0.16)' : painelBg,
                      color: visibilidade === 'privado' ? '#D4AF37' : corSec,
                      border: borda,
                    }}
                  >
                    <Lock size={12} /> Privado (só você)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibilidade('escritorio')}
                    className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full"
                    style={{
                      background: visibilidade === 'escritorio' ? 'rgba(212,175,55,0.16)' : painelBg,
                      color: visibilidade === 'escritorio' ? '#D4AF37' : corSec,
                      border: borda,
                    }}
                  >
                    <Users size={12} /> Liberar para todo o escritório
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="px-4 py-2 rounded-xl text-sm"
                    style={{ color: corSec, border: borda }}
                    onClick={() => setPasso('variaveis')}
                  >
                    Ajustar variáveis
                  </button>
                  <button
                    type="button"
                    className="btn-gold inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold"
                    disabled={busy}
                    onClick={() => void iniciarRevisao()}
                  >
                    {busy ? <Loader2 className="animate-spin" size={14} /> : <Check size={14} />}
                    Revisar e continuar
                  </button>
                </div>
              </div>
            )}

            {passo === 'revisao' && (
              <div className="space-y-4">
                <RevisaoModeloCard
                  itens={itensRevisao}
                  semProblemas={semProblemas}
                  mensagemVazia={msgVazia}
                  loading={revisaoLoading}
                  busy={busy}
                  isLight={isLight}
                  onCorrigirItem={(item) => void aplicarCorrecoesLocais([item.id])}
                  onIgnorarItem={(item) => void ignorarItens([item.id])}
                  onCorrigirTodos={() =>
                    void aplicarCorrecoesLocais(
                      itensRevisao.filter((i) => i.status === 'pendente').map((i) => i.id),
                    )
                  }
                  onCorrigirSoErros={() =>
                    void aplicarCorrecoesLocais(
                      itensRevisao
                        .filter((i) => i.status === 'pendente' && i.gravidade === 'erro')
                        .map((i) => i.id),
                    )
                  }
                  onManterComoEsta={manterComoEsta}
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="px-4 py-2 rounded-xl text-sm"
                    style={{ color: corSec, border: borda }}
                    onClick={() => setPasso('ladoalado')}
                    disabled={busy || revisaoLoading}
                  >
                    Voltar ao lado a lado
                  </button>
                  <button
                    type="button"
                    className="btn-gold inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold"
                    disabled={busy || revisaoLoading || !podeSalvar}
                    onClick={() => void salvarAprovado()}
                  >
                    {busy ? <Loader2 className="animate-spin" size={14} /> : <Check size={14} />}
                    Aprovar e salvar modelo
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
