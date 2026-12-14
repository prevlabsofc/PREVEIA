'use client'

import { useCallback, useEffect, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import {
  TextStyle,
  Color,
  FontFamily,
  FontSize,
} from '@tiptap/extension-text-style'
import Highlight from '@tiptap/extension-highlight'
import Placeholder from '@tiptap/extension-placeholder'
import { Save, Loader2 } from 'lucide-react'
import { criarVersao } from '@/lib/editor/versoes'
import { EditorToolbar } from '@/components/editor/EditorToolbar'
import { EditorCabecalho } from '@/components/editor/EditorCabecalho'
import { AbrirDocx } from '@/components/editor/AbrirDocx'
import { DownloadAcoes } from '@/components/editor/DownloadAcoes'
import { ChatEdicaoPanel } from '@/components/editor/ChatEdicaoPanel'
import { VersoesPanel } from '@/components/editor/VersoesPanel'
import { CitacaoNaoVerificada } from '@/components/CitacaoNaoVerificada'
import '@/components/editor/editor-surface.css'
import '@/components/editor/folha-documento.css'

export type DocumentoEditorProps = {
  /** ID em public.documents — necessário para versões persistidas. */
  documentId?: string | null
  lawyerId?: string | null
  officeId?: string | null
  tituloInicial?: string
  htmlInicial?: string
  /** Stub até Prompt C. */
  logoUrl?: string | null
  onTituloChange?: (titulo: string) => void
  onHtmlChange?: (html: string) => void
}

/**
 * Editor tipo Word (TipTap).
 * Edição manual NÃO consome cota — não chama lib/planos/cota.
 */
export function DocumentoEditor({
  documentId = null,
  lawyerId = null,
  officeId = null,
  tituloInicial = 'Documento sem título',
  htmlInicial = '<p></p>',
  logoUrl = null,
  onTituloChange,
  onHtmlChange,
}: DocumentoEditorProps) {
  const [titulo, setTitulo] = useState(tituloInicial)
  const [html, setHtml] = useState(htmlInicial)
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState<string | null>(null)
  const [refreshVersoes, setRefreshVersoes] = useState(0)
  const [aba, setAba] = useState<'chat' | 'versoes'>('chat')
  /** .docx original (base64) para aplicar as mesmas ops no aceite. */
  const [docxBase64, setDocxBase64] = useState<string | null>(null)

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TextStyle,
      Color,
      FontFamily,
      FontSize,
      Highlight.configure({ multicolor: false }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Placeholder.configure({
        placeholder: 'Comece a escrever ou abra um arquivo .docx…',
      }),
    ],
    content: htmlInicial,
    editorProps: {
      attributes: {
        class:
          'marple-editor-surface outline-none min-h-[240px]',
      },
    },
    onUpdate: ({ editor: ed }) => {
      const next = ed.getHTML()
      setHtml(next)
      onHtmlChange?.(next)
    },
  })

  useEffect(() => {
    setTitulo(tituloInicial)
  }, [tituloInicial])

  useEffect(() => {
    if (!editor) return
    if (htmlInicial === editor.getHTML()) return
    editor.commands.setContent(htmlInicial, { emitUpdate: false })
    setHtml(htmlInicial)
  }, [htmlInicial, editor])

  const setHtmlNoEditor = useCallback(
    (next: string) => {
      editor?.commands.setContent(next, { emitUpdate: false })
      setHtml(next)
      onHtmlChange?.(next)
    },
    [editor, onHtmlChange],
  )

  async function salvarVersao(origem: 'manual' | 'chat' = 'manual') {
    if (!documentId || !lawyerId) {
      setSaveMsg(
        'Informe documentId e lawyerId (query ?id=) para persistir versões.',
      )
      return
    }
    setSaving(true)
    setSaveMsg(null)
    const res = await criarVersao({
      document_id: documentId,
      lawyer_id: lawyerId,
      office_id: officeId,
      conteudo: editor?.getHTML() ?? html,
      origem,
      rotulo: origem === 'manual' ? 'Salvo manualmente' : 'Após chat',
    })
    if (res.error) setSaveMsg(res.error)
    else {
      setSaveMsg('Versão salva.')
      setRefreshVersoes((n) => n + 1)
    }
    setSaving(false)
  }

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AbrirDocx
            onHtml={(h, meta) => {
              setHtmlNoEditor(h)
              if (meta.docxBase64) setDocxBase64(meta.docxBase64)
              const nome = meta.nomeArquivo.replace(/\.docx$/i, '')
              if (nome && titulo === tituloInicial) {
                setTitulo(nome)
                onTituloChange?.(nome)
              }
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <DownloadAcoes html={html} titulo={titulo} />
            <button
              type="button"
              disabled={saving}
              onClick={() => void salvarVersao('manual')}
              className="inline-flex items-center gap-1.5 rounded-md bg-amber-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Salvar versão
            </button>
          </div>
        </div>
        {saveMsg && (
          <p className="text-xs text-black/50 dark:text-white/45">{saveMsg}</p>
        )}

        <div className="rounded-xl border border-black/10 shadow-sm dark:border-white/10 overflow-hidden">
          <div className="space-y-3 border-b border-black/5 p-4 dark:border-white/5 bg-white/80 dark:bg-[#12141a]">
            <EditorCabecalho
              titulo={titulo}
              logoUrl={logoUrl}
              onTituloChange={(v) => {
                setTitulo(v)
                onTituloChange?.(v)
              }}
            />
            <EditorToolbar editor={editor} />
          </div>
          {/* Folha branca fixa: não herda tema / .dark */}
          <div className="folha-mesa p-4 sm:p-6" style={{ background: 'var(--folha-mesa)' }}>
            <div className="folha-pagina">
              <EditorContent editor={editor} />
            </div>
          </div>
        </div>

        <CitacaoNaoVerificada
          text={html.replace(/<[^>]+>/g, ' ')}
          documentId={documentId}
          className="mt-1"
          onReplaceCitation={(from, to) => {
            if (!from || !html.includes(from)) return
            setHtmlNoEditor(html.replace(from, to))
          }}
        />
      </div>

      <div className="w-full shrink-0 space-y-3 lg:w-[340px]">
        <div className="flex gap-1 rounded-lg border border-black/10 p-1 dark:border-white/10">
          <button
            type="button"
            onClick={() => setAba('chat')}
            className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium ${
              aba === 'chat'
                ? 'bg-amber-500/20 text-amber-900 dark:text-amber-100'
                : 'text-black/50 dark:text-white/45'
            }`}
          >
            Chat
          </button>
          <button
            type="button"
            onClick={() => setAba('versoes')}
            className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium ${
              aba === 'versoes'
                ? 'bg-amber-500/20 text-amber-900 dark:text-amber-100'
                : 'text-black/50 dark:text-white/45'
            }`}
          >
            Versões
          </button>
        </div>

        {aba === 'chat' ? (
          <ChatEdicaoPanel
            documentId={documentId}
            htmlAtual={html}
            docxBase64={docxBase64}
            onAplicar={(h) => {
              setHtmlNoEditor(h)
            }}
            onDesfazerProposta={(antes) => setHtmlNoEditor(antes)}
            onAceitar={(_html, meta) => {
              if (meta?.docxBase64) setDocxBase64(meta.docxBase64)
              // Cota já debitada no stream (1 mensagem). Persiste versão origem=chat.
              void salvarVersao('chat')
            }}
          />
        ) : (
          <VersoesPanel
            documentId={documentId}
            lawyerId={lawyerId}
            officeId={officeId}
            htmlAtual={html}
            refreshKey={refreshVersoes}
            onRestaurar={(h) => setHtmlNoEditor(h)}
          />
        )}
      </div>
    </div>
  )
}
