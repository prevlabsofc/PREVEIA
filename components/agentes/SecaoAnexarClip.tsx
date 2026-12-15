'use client'

/**
 * Upload/leitura de anexos por seção do formulário SM (clipe no título).
 * PDF/JPG/PNG/DOCX; até 10 arquivos / 20MB; extrai só campos da seção;
 * conflito Usar/Manter; vincula ao caso quando há documentId+officeId.
 */

import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import {
  ANEXO_MAX_ARQUIVOS,
  ANEXO_MAX_BYTES,
  ACCEPT_ATTR,
  ehTipoAceito,
  formatarTamanho,
} from '@/lib/anexos/types'
import { uploadAnexo } from '@/lib/anexos/upload'
import {
  compararCamposComForm,
  detectarTipoAnexo,
  extrairCamposDoTexto,
  type CampoExtraido,
  type ConflitoCampo,
} from '@/lib/documentos/anexos-campos'
import type { Database } from '@/lib/supabase/database.types'
import { showToast } from '@/lib/ui/toast'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

export const CAMPOS_POR_SECAO_SM: Record<string, string[]> = {
  mae: [
    'nome',
    'cpf',
    'data_nascimento',
    'rg',
    'estado_civil',
    'sexo_parte_autora',
    'profession',
    'profissao',
  ],
  endereco: [
    'autor_cep',
    'autor_logradouro',
    'autor_numero',
    'autor_bairro',
    'autor_municipio',
    'autor_uf',
    'autor_zona',
    'subsecao_judiciaria',
  ],
  atividade_rural: [
    'periodo_segurado',
    'afastamento_gestacao',
    'forma_exercicio',
    'trabalho_fora_atividade_rural',
  ],
  crianca: [
    'nome_crianca',
    'data_nascimento_crianca',
    'cpf_crianca',
    'sexo_crianca',
  ],
  processo: [
    'nb',
    'motivo_inss',
    'data_requerimento',
    'data_indeferimento',
    'protocolo_recurso',
    'data_recurso',
    'houve_recurso',
  ],
  provas: [],
  complementos: ['contexto', 'extras', 'observacoes_cliente'],
}

export function useSecaoAnexar(opts: {
  secao: string
  formData: Record<string, string>
  onFormDataChange: (patch: Record<string, string>) => void
  documentId?: string | null
  clientId?: string | null
  officeId?: string | null
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [progresso, setProgresso] = useState<string | null>(null)
  const [conflitos, setConflitos] = useState<ConflitoCampo[] | null>(null)
  const pendentesRef = useRef<CampoExtraido[]>([])

  const camposSecao = useMemo(
    () => CAMPOS_POR_SECAO_SM[opts.secao] || [],
    [opts.secao],
  )

  const aplicarCampos = useCallback(
    (extraidos: CampoExtraido[], decidir: 'usar' | 'manter') => {
      const patch: Record<string, string> = {}
      for (const e of extraidos) {
        if (camposSecao.length && !camposSecao.includes(e.campo)) continue
        const atual = String(opts.formData[e.campo] || '').trim()
        if (!atual || decidir === 'usar') {
          patch[e.campo] = e.valor
        }
      }
      if (Object.keys(patch).length) opts.onFormDataChange(patch)
      setConflitos(null)
      pendentesRef.current = []
    },
    [camposSecao, opts],
  )

  const processarArquivos = useCallback(
    async (files: FileList | File[]) => {
      const lista = Array.from(files).filter(ehTipoAceito).slice(0, ANEXO_MAX_ARQUIVOS)
      if (!lista.length) {
        showToast('Use PDF, JPG, PNG ou DOCX (até 20 MB).')
        return
      }
      setUploading(true)
      const todosExtraidos: CampoExtraido[] = []
      try {
        for (let i = 0; i < lista.length; i++) {
          const file = lista[i]
          if (file.size > ANEXO_MAX_BYTES) {
            showToast(
              `${file.name}: maior que ${formatarTamanho(ANEXO_MAX_BYTES)}.`,
            )
            continue
          }
          setProgresso(`Enviando ${i + 1}/${lista.length}: ${file.name}`)

          try {
            const checar = await fetch('/api/armazenamento/checar', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                name: file.name,
                size: file.size,
                mime: file.type,
              }),
            })
            if (checar.status === 402 || checar.status === 403) {
              showToast('Limite de armazenamento do plano atingido.')
              break
            }
          } catch {
            // segue
          }

          if (opts.documentId && opts.officeId) {
            try {
              const meta = await uploadAnexo({
                supabase,
                file,
                officeId: opts.officeId,
                contexto: 'peticao',
                refId: opts.documentId,
              })
              await supabase.from('document_anexos').insert({
                document_id: opts.documentId,
                office_id: opts.officeId,
                client_id: opts.clientId || null,
                nome: file.name,
                mime: file.type || meta.mime,
                size_bytes: file.size,
                storage_path: meta.path,
                status: 'pendente',
                citar_nas_provas: true,
                origem: `secao:${opts.secao}`,
              })
            } catch {
              // leitura local ainda pode seguir
            }
          }

          setProgresso(`Lendo ${file.name}…`)
          try {
            const fd = new FormData()
            fd.append('file', file)
            const res = await fetch('/api/anexos/analisar', {
              method: 'POST',
              body: fd,
            })
            const json = (await res.json().catch(() => ({}))) as {
              texto?: string
              resumoEstruturado?: { tipo_documento?: string | null }
              error?: string
            }
            const texto = String(json.texto || '')
            const tipo = detectarTipoAnexo({
              nome: file.name,
              texto,
              tipoIa: json.resumoEstruturado?.tipo_documento,
            })
            let extraidos = extrairCamposDoTexto(tipo, texto)
            if (camposSecao.length) {
              extraidos = extraidos.filter((c) =>
                camposSecao.includes(c.campo),
              )
            }
            todosExtraidos.push(...extraidos)
          } catch {
            showToast(`Não foi possível ler ${file.name}`)
          }
        }

        if (todosExtraidos.length) {
          const comps = compararCamposComForm(opts.formData, todosExtraidos)
          const comConflito = comps.filter((c) => c.status === 'conflito')
          const vazios = comps.filter((c) => c.status === 'vazio')
          if (vazios.length) {
            const patch: Record<string, string> = {}
            for (const v of vazios) patch[v.campo] = v.documento
            opts.onFormDataChange(patch)
          }
          if (comConflito.length) {
            pendentesRef.current = todosExtraidos
            setConflitos(comConflito)
          } else if (vazios.length) {
            showToast(
              `${vazios.length} campo(s) preenchido(s) a partir do anexo.`,
            )
          } else {
            showToast('Anexo lido — nenhum campo novo desta seção.')
          }
        } else {
          showToast('Anexo processado. Nenhum campo desta seção extraído.')
        }
      } finally {
        setUploading(false)
        setProgresso(null)
        if (inputRef.current) inputRef.current.value = ''
      }
    },
    [camposSecao, opts],
  )

  const abrirPicker = useCallback(() => {
    inputRef.current?.click()
  }, [])

  const uiConflito: ReactNode =
    conflitos && conflitos.length > 0 ? (
      <div
        className="secao-anexo-conflito"
        role="dialog"
        aria-label="Conflito de campos"
      >
        <p className="text-sm font-semibold mb-2">
          O documento tem dados diferentes. Usar do documento ou manter o atual?
        </p>
        <ul className="text-xs space-y-1 mb-3">
          {conflitos.map((c) => (
            <li key={c.campo}>
              <strong>{c.rotulo}:</strong> atual “{c.atual}” → doc “
              {c.documento}”
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <button
            type="button"
            className="peticao-btn-primary"
            onClick={() => aplicarCampos(pendentesRef.current, 'usar')}
          >
            Usar do documento
          </button>
          <button
            type="button"
            className="peticao-btn-secondary"
            onClick={() => {
              setConflitos(null)
              pendentesRef.current = []
            }}
          >
            Manter atual
          </button>
        </div>
      </div>
    ) : null

  const inputEl = (
    <input
      ref={inputRef}
      type="file"
      accept={ACCEPT_ATTR}
      multiple
      className="hidden"
      aria-hidden
      tabIndex={-1}
      onChange={(e) => {
        if (e.target.files?.length) void processarArquivos(e.target.files)
      }}
    />
  )

  return {
    inputRef,
    abrirPicker,
    uploading,
    progresso,
    inputEl,
    uiConflito,
  }
}

export function SecaoAnexarExtras({
  uploading,
  progresso,
  inputEl,
  uiConflito,
}: {
  uploading: boolean
  progresso: string | null
  inputEl: ReactNode
  uiConflito: ReactNode
}) {
  return (
    <>
      {inputEl}
      {uploading && progresso ? (
        <p className="peticao-form-help" style={{ color: '#D9A21B' }}>
          {progresso}
        </p>
      ) : null}
      {uiConflito}
    </>
  )
}
