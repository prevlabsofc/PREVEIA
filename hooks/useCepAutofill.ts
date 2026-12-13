'use client'

import { useEffect, useRef, useState } from 'react'
import { buscarEnderecoPorCep, normalizarCepDigitos } from '@/lib/viacep'

export type CepAutofillEndereco = {
  cep: string
  logradouro: string
  bairro: string
  cidade: string
  uf: string
}

export type UseCepAutofillOptions = {
  /** CEP controlado do formulário (com ou sem hífen). */
  cep: string
  /**
   * Valores atuais de rua/bairro — usados só para a regra de edição manual
   * quando o CEP NÃO mudou (nesse caso o hook nem rebusca).
   */
  logradouroAtual?: string
  bairroAtual?: string
  /** Aplica no estado persistido do form (petForm / form_data / etc.). */
  onApply: (endereco: CepAutofillEndereco) => void
  enabled?: boolean
}

export type UseCepAutofillResult = {
  loading: boolean
  /** Mensagem discreta (ex.: "CEP não encontrado"); null se ok. */
  erro: string | null
}

/**
 * Autopreenche logradouro/bairro/cidade/UF sempre que o CEP mudar para
 * outro valor válido de 8 dígitos. Cancela request anterior e ignora
 * resposta atrasada. Não mexe em número/complemento/nome.
 */
export function useCepAutofill({
  cep,
  onApply,
  enabled = true,
}: UseCepAutofillOptions): UseCepAutofillResult {
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const lastSuccessCepRef = useRef<string | null>(null)
  const requestCepRef = useRef<string | null>(null)
  const onApplyRef = useRef(onApply)
  onApplyRef.current = onApply

  useEffect(() => {
    if (!enabled) return

    const digits = normalizarCepDigitos(cep)

    if (digits.length !== 8) {
      // Incompleto/inválido: não apaga endereço; libera próxima busca
      // (inclui redigitar o mesmo CEP depois de apagar).
      lastSuccessCepRef.current = null
      requestCepRef.current = null
      setLoading(false)
      setErro(null)
      return
    }

    // Mesmo CEP já buscado com sucesso → não rebusca / não sobrescreve
    // edição manual de rua/bairro.
    if (digits === lastSuccessCepRef.current) return

    const ac = new AbortController()
    requestCepRef.current = digits
    setLoading(true)
    setErro(null)

    void (async () => {
      const result = await buscarEnderecoPorCep(digits, {
        signal: ac.signal,
        timeoutMs: 6000,
      })

      if (ac.signal.aborted) return
      if (requestCepRef.current !== digits) return

      setLoading(false)

      if (!result.ok) {
        if (result.reason === 'aborted') return
        lastSuccessCepRef.current = null
        if (result.reason === 'not_found') {
          setErro('CEP não encontrado')
        } else if (result.reason === 'timeout') {
          setErro('Tempo esgotado ao buscar CEP')
        } else {
          setErro('Não foi possível buscar o CEP')
        }
        return
      }

      // CEP novo (diferente do último sucesso) → sempre sobrescreve
      lastSuccessCepRef.current = digits
      setErro(null)
      onApplyRef.current({
        cep: result.data.cep,
        logradouro: result.data.logradouro,
        bairro: result.data.bairro,
        cidade: result.data.cidade,
        uf: result.data.uf,
      })
    })()

    return () => {
      ac.abort()
    }
  }, [cep, enabled])

  return { loading, erro }
}
