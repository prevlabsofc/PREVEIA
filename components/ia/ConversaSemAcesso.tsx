'use client'

import { useState } from 'react'
import { Loader2, Lock, RefreshCw } from 'lucide-react'
import { showToast } from '@/lib/ui/toast'

type Props = {
  conversaId: string
  isLight?: boolean
  motivo?: 'sem_permissao' | 'nao_encontrada' | 'erro_carregamento'
  onTentarDeNovo?: () => void
}

export function ConversaSemAcesso({
  conversaId,
  isLight = false,
  motivo = 'sem_permissao',
  onTentarDeNovo,
}: Props) {
  const [enviando, setEnviando] = useState(false)
  const [pedidoEnviado, setPedidoEnviado] = useState(false)

  async function pedirAcesso() {
    setEnviando(true)
    try {
      const res = await fetch(`/api/ia-conversas/${conversaId}/pedir-acesso`, {
        method: 'POST',
      })
      const data = (await res.json().catch(() => ({}))) as {
        ja_tem_acesso?: boolean
        error?: string
      }
      if (res.ok) {
        if (data.ja_tem_acesso) {
          window.location.reload()
          return
        }
        setPedidoEnviado(true)
        showToast('Pedido enviado ao dono da conversa.', 'ok')
        return
      }
      showToast(
        data.error === 'nao_encontrada'
          ? 'Conversa não encontrada.'
          : 'Não foi possível pedir acesso.',
        'erro',
      )
    } finally {
      setEnviando(false)
    }
  }

  const titulo =
    motivo === 'nao_encontrada'
      ? 'Conversa não encontrada'
      : motivo === 'erro_carregamento'
        ? 'Não foi possível carregar a conversa agora'
        : 'Você não tem acesso a esta conversa'

  const texto =
    motivo === 'nao_encontrada'
      ? 'Esta conversa não existe ou foi excluída.'
      : motivo === 'erro_carregamento'
        ? 'Houve uma falha temporária ao buscar esta conversa. Tente de novo em instantes.'
        : 'Peça acesso ao dono para visualizar ou editar.'

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center">
      <div
        className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
        style={{
          background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
          color: '#D4AF37',
        }}
      >
        <Lock size={22} />
      </div>
      <h1
        className="text-xl font-semibold mb-2"
        style={{ color: isLight ? '#18213A' : '#F5F0E6' }}
      >
        {titulo}
      </h1>
      <p className="text-sm opacity-70 max-w-sm mb-6">{texto}</p>
      {motivo === 'sem_permissao' && (
        <button
          type="button"
          className="btn-gold h-11 px-5 rounded-xl text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
          disabled={enviando || pedidoEnviado || !conversaId}
          onClick={() => void pedirAcesso()}
        >
          {enviando ? <Loader2 size={16} className="animate-spin" /> : null}
          {pedidoEnviado ? 'Pedido enviado' : 'Pedir acesso'}
        </button>
      )}
      {motivo === 'erro_carregamento' && (
        <button
          type="button"
          className="btn-gold h-11 px-5 rounded-xl text-sm font-medium inline-flex items-center gap-2"
          onClick={() => onTentarDeNovo?.()}
        >
          <RefreshCw size={16} />
          Tentar de novo
        </button>
      )}
    </div>
  )
}
