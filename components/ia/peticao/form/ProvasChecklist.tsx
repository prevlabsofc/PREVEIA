'use client'

import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { Pencil, Trash2, Upload } from 'lucide-react'

type ProvaItem = {
  id: string
  texto: string
  padrao?: string
  custom: boolean
}

function criarItensPadrao(opcoes: string[]): ProvaItem[] {
  return opcoes.map((texto, i) => ({
    id: `padrao-${i}`,
    texto,
    padrao: texto,
    custom: false,
  }))
}

function idCustom(): string {
  return `custom-${
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
  }`
}

/** Checklist de provas + adicionar + anexar imagens (lógica do SM Rural). */
export function ProvasChecklist({
  provas,
  setProvas,
  provasOpcoes,
  imagensPreview,
  handleImagemUpload,
  removerImagem,
  outrasProvas,
  onLimparOutrasProvas,
}: {
  provas: string[]
  setProvas: Dispatch<SetStateAction<string[]>>
  provasOpcoes: string[]
  imagensPreview: string[]
  handleImagemUpload: (e: React.ChangeEvent<HTMLInputElement>) => void
  removerImagem: (i: number) => void
  /** Migra linhas de `outras_provas` do formData. */
  outrasProvas?: string
  onLimparOutrasProvas?: () => void
}) {
  const [itensProva, setItensProva] = useState<ProvaItem[]>(() =>
    criarItensPadrao(provasOpcoes),
  )
  const [marcadosProva, setMarcadosProva] = useState<string[]>([])
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [editOriginal, setEditOriginal] = useState('')
  const editInputRef = useRef<HTMLInputElement>(null)
  const ignorarBlurRef = useRef(false)
  const ultimaMigracaoOutrasRef = useRef('')

  useEffect(() => {
    const textos = itensProva
      .filter(i => marcadosProva.includes(i.id))
      .map(i => i.texto)
    setProvas(prev => {
      if (
        prev.length === textos.length &&
        prev.every((t, i) => t === textos[i])
      ) {
        return prev
      }
      return textos
    })
  }, [itensProva, marcadosProva, setProvas])

  useEffect(() => {
    const raw = (outrasProvas || '').trim()
    if (!raw) return
    if (ultimaMigracaoOutrasRef.current === raw) {
      onLimparOutrasProvas?.()
      return
    }
    ultimaMigracaoOutrasRef.current = raw
    const linhas = raw
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean)
    onLimparOutrasProvas?.()
    if (!linhas.length) return
    const novos: ProvaItem[] = linhas.map(texto => ({
      id: idCustom(),
      texto,
      custom: true,
    }))
    setItensProva(prev => [...prev, ...novos])
    setMarcadosProva(prev => [...prev, ...novos.map(n => n.id)])
  }, [outrasProvas, onLimparOutrasProvas])

  useEffect(() => {
    if (!editandoId) return
    const el = editInputRef.current
    if (!el) return
    el.focus()
    el.select()
  }, [editandoId])

  function toggleProva(id: string) {
    setMarcadosProva(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    )
  }

  function iniciarEdicao(item: ProvaItem) {
    setEditandoId(item.id)
    setEditDraft(item.texto)
    setEditOriginal(item.texto)
  }

  function cancelarEdicao() {
    const id = editandoId
    if (!id) return
    const item = itensProva.find(i => i.id === id)
    const original = editOriginal
    setEditandoId(null)
    setEditDraft('')
    setEditOriginal('')
    if (item?.custom && !original.trim()) {
      setItensProva(prev => prev.filter(i => i.id !== id))
      setMarcadosProva(prev => prev.filter(x => x !== id))
      return
    }
    setItensProva(prev =>
      prev.map(i => (i.id === id ? { ...i, texto: original } : i)),
    )
  }

  function salvarEdicao(abrirNova: boolean) {
    const id = editandoId
    if (!id) return
    const texto = editDraft.trim()
    const item = itensProva.find(i => i.id === id)
    if (!texto) {
      if (item?.custom && !editOriginal.trim()) {
        setItensProva(prev => prev.filter(i => i.id !== id))
        setMarcadosProva(prev => prev.filter(x => x !== id))
      }
      setEditandoId(null)
      setEditDraft('')
      setEditOriginal('')
      return
    }
    setItensProva(prev =>
      prev.map(i => (i.id === id ? { ...i, texto } : i)),
    )
    setEditandoId(null)
    setEditDraft('')
    setEditOriginal('')
    if (abrirNova) {
      queueMicrotask(() => adicionarProva())
    }
  }

  function adicionarProva() {
    const id = idCustom()
    setItensProva(prev => [...prev, { id, texto: '', custom: true }])
    setMarcadosProva(prev => (prev.includes(id) ? prev : [...prev, id]))
    setEditandoId(id)
    setEditDraft('')
    setEditOriginal('')
  }

  function removerProvaCustom(id: string) {
    setItensProva(prev => prev.filter(i => i.id !== id))
    setMarcadosProva(prev => prev.filter(x => x !== id))
    if (editandoId === id) {
      setEditandoId(null)
      setEditDraft('')
      setEditOriginal('')
    }
  }

  function restaurarProvasPadrao() {
    if (
      !window.confirm(
        `Restaurar as ${provasOpcoes.length} provas padrão?\n\nTextos editados voltarão ao original e provas adicionadas serão removidas.`,
      )
    ) {
      return
    }
    setItensProva(criarItensPadrao(provasOpcoes))
    setMarcadosProva(prev => prev.filter(id => id.startsWith('padrao-')))
    setEditandoId(null)
    setEditDraft('')
    setEditOriginal('')
  }

  void provas

  return (
    <div className="peticao-provas">
      <div className="peticao-provas-cabecalho">
        <span className="peticao-form-label" style={{ marginBottom: 0 }}>
          Provas disponíveis
        </span>
        <button
          type="button"
          className="peticao-provas-restaurar"
          onClick={restaurarProvasPadrao}
        >
          Restaurar padrão
        </button>
      </div>

      <div className="peticao-provas-box">
        {itensProva.map(item => {
          const checked = marcadosProva.includes(item.id)
          const editing = editandoId === item.id
          const edited =
            !item.custom &&
            item.padrao !== undefined &&
            item.texto !== item.padrao
          return (
            <div
              key={item.id}
              role="checkbox"
              aria-checked={checked}
              tabIndex={editing ? -1 : 0}
              className="peticao-prova-item"
              data-checked={checked ? 'true' : 'false'}
              data-editing={editing ? 'true' : 'false'}
              data-edited={edited ? 'true' : 'false'}
              onClick={() => toggleProva(item.id)}
              onKeyDown={e => {
                if (editing) return
                const t = e.target as HTMLElement | null
                if (
                  t &&
                  (t.tagName === 'INPUT' ||
                    t.tagName === 'TEXTAREA' ||
                    t.isContentEditable)
                ) {
                  return
                }
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  toggleProva(item.id)
                }
              }}
            >
              <div className="peticao-check" aria-hidden>
                {checked ? <span className="peticao-check-mark">✓</span> : null}
              </div>
              {editing ? (
                <input
                  ref={editInputRef}
                  className="peticao-prova-input"
                  value={editDraft}
                  placeholder="Nome do documento — o que ele comprova"
                  onClick={e => e.stopPropagation()}
                  onChange={e => setEditDraft(e.target.value)}
                  onBlur={() => {
                    if (ignorarBlurRef.current) {
                      ignorarBlurRef.current = false
                      return
                    }
                    salvarEdicao(false)
                  }}
                  onKeyDown={e => {
                    e.stopPropagation()
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      ignorarBlurRef.current = true
                      const sequencia = item.custom && !editOriginal.trim()
                      salvarEdicao(sequencia)
                    } else if (e.key === 'Escape') {
                      e.preventDefault()
                      ignorarBlurRef.current = true
                      cancelarEdicao()
                    }
                  }}
                  spellCheck={true}
                  aria-label="Editar prova"
                />
              ) : (
                <span className="peticao-prova-texto">{item.texto}</span>
              )}
              {edited ? (
                <span className="peticao-prova-editado" title="Texto editado" aria-hidden />
              ) : null}
              {item.custom ? (
                <button
                  type="button"
                  className="peticao-prova-acao peticao-prova-lixeira"
                  aria-label="Remover prova"
                  title="Remover"
                  onClick={e => {
                    e.stopPropagation()
                    removerProvaCustom(item.id)
                  }}
                >
                  <Trash2 size={15} strokeWidth={1.75} />
                </button>
              ) : null}
              <button
                type="button"
                className="peticao-prova-acao peticao-prova-lapis"
                aria-label="Editar prova"
                title="Editar"
                onClick={e => {
                  e.stopPropagation()
                  if (editing) return
                  iniciarEdicao(item)
                }}
              >
                <Pencil size={15} strokeWidth={1.75} />
              </button>
            </div>
          )
        })}
      </div>

      <button
        type="button"
        className="peticao-prova-adicionar"
        onClick={adicionarProva}
      >
        + Adicionar prova
      </button>

      <div
        className="peticao-provas-upload"
        onDragOver={(e) => {
          e.preventDefault()
          e.stopPropagation()
        }}
        onDrop={(e) => {
          e.preventDefault()
          e.stopPropagation()
          const dt = e.dataTransfer
          if (!dt?.files?.length) return
          // Reusa o mesmo handler do input file
          const fake = {
            target: { files: dt.files },
          } as unknown as React.ChangeEvent<HTMLInputElement>
          handleImagemUpload(fake)
        }}
      >
        <div className="peticao-provas-upload-inner">
          <Upload size={18} className="peticao-provas-upload-icon" aria-hidden />
          <span className="peticao-provas-upload-text">
            Arraste ou anexe documentos / imagens de prova
          </span>
          <label className="peticao-btn-outline-gold peticao-provas-upload-btn">
            Selecionar arquivos
            <input
              type="file"
              accept="image/*,.pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,application/pdf"
              multiple
              className="hidden"
              onChange={handleImagemUpload}
            />
          </label>
        </div>
        {imagensPreview.length > 0 && (
          <div className="peticao-provas-thumbs">
            {imagensPreview.map((src, i) => (
              <div key={i} className="peticao-provas-thumb">
                <img src={src} alt={`prova-${i}`} />
                <button
                  type="button"
                  onClick={() => removerImagem(i)}
                  aria-label="Remover imagem"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
