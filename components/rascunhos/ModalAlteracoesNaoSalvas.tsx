'use client'

import { MarpleModal } from '@/components/ui/MarpleModalPortal'
import type { ModalSaidaEstado } from '@/hooks/useConfirmarSaida'

type Props = {
  estado: ModalSaidaEstado
  isLight?: boolean
}

export function ModalAlteracoesNaoSalvas({ estado, isLight = false }: Props) {
  const { aberto, salvando, salvarRascunho, descartar, continuarEditando } = estado

  return (
    <MarpleModal
      open={aberto}
      onClose={continuarEditando}
      title="Você tem alterações não salvas."
      maxWidthClass="max-w-md"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 w-full">
          <button
            type="button"
            className="peticao-btn-secondary w-full sm:w-auto"
            onClick={continuarEditando}
            disabled={salvando}
          >
            Continuar editando
          </button>
          <button
            type="button"
            className="peticao-btn-secondary w-full sm:w-auto"
            onClick={descartar}
            disabled={salvando}
          >
            Descartar
          </button>
          <button
            type="button"
            className="peticao-btn-primary w-full sm:w-auto"
            onClick={() => void salvarRascunho()}
            disabled={salvando}
          >
            {salvando ? 'Salvando…' : 'Salvar rascunho'}
          </button>
        </div>
      }
    >
      <p
        className="text-sm leading-relaxed"
        style={{ color: isLight ? '#4B5563' : '#A3A3A3' }}
      >
        Salve o rascunho para continuar depois, ou descarte as alterações desta sessão.
      </p>
    </MarpleModal>
  )
}