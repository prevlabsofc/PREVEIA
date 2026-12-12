'use client'

type Props = {
  titulo: string
  onTituloChange?: (v: string) => void
  /** URL do logo — Prompt C fornecerá a fonte real. */
  logoUrl?: string | null
}

/**
 * Cabeçalho do documento no editor.
 * TODO-INTEGRACAO (Prompt C): conectar logo do escritório/advogado
 * (prefs de documento / logo no cabeçalho) em vez do stub abaixo.
 */
export function EditorCabecalho({ titulo, onTituloChange, logoUrl }: Props) {
  // TODO-INTEGRACAO Prompt C: carregar logo via lib/documento-logo-prefs (ou equivalente).
  const src = logoUrl ?? null

  return (
    <div className="flex items-start gap-4 border-b border-black/10 pb-4 dark:border-white/10">
      <div
        className="flex h-14 w-28 shrink-0 items-center justify-center overflow-hidden rounded border border-dashed border-black/20 bg-white/60 dark:border-white/20 dark:bg-white/5"
        title="Logo do cabeçalho"
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="Logo" className="max-h-12 max-w-full object-contain" />
        ) : (
          <span className="px-2 text-center text-[10px] uppercase tracking-wide text-black/40 dark:text-white/40">
            Logo
            <br />
            (stub)
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <label className="mb-1 block text-xs font-medium text-black/50 dark:text-white/50">
          Título do documento
        </label>
        <input
          value={titulo}
          onChange={(e) => onTituloChange?.(e.target.value)}
          className="w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-lg font-semibold outline-none focus:border-amber-500/50 dark:border-white/10"
          placeholder="Sem título"
        />
        <p className="mt-1 text-[11px] text-black/40 dark:text-white/35">
          Edição manual não consome cota de mensagens.
        </p>
      </div>
    </div>
  )
}
