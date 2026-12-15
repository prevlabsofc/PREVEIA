'use client'

import { useMemo, useState } from 'react'
import { ClienteCombobox } from '@/components/clientes/ClienteCombobox'
import { PeticaoChatCard } from '@/components/ia/peticao/PeticaoChatCard'
import {
  CAMPOS_COLETA_SEGURO_DEFESO,
  labelCampoColetaSeguroDefeso,
  type CampoColetaSeguroDefeso,
} from '@/lib/ia/detectar-seguro'
import { mascaraCPF, mascaraDataBR } from '@/lib/validar-form-peticao'

type Props = {
  isLight: boolean
  prompt: string
  dadosIniciais: Record<string, string>
  clienteIdInicial?: string | null
  done?: boolean
  onAbrirFormularioCompleto: (opts: {
    dados: Record<string, string>
    clienteId: string | null
  }) => void
  onPatch?: (dados: Record<string, string>, clienteId: string | null) => void
}

const CAMPOS_DATA: ReadonlySet<string> = new Set(['der', 'data_indeferimento'])

export function SeguroDefesoColetaCard({
  isLight,
  prompt,
  dadosIniciais,
  clienteIdInicial = null,
  done = false,
  onAbrirFormularioCompleto,
  onPatch,
}: Props) {
  const [dados, setDados] = useState<Record<string, string>>(() => ({
    ...dadosIniciais,
  }))
  const [clienteId, setClienteId] = useState<string>(clienteIdInicial || '')

  const inputCls = isLight
    ? 'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900'
    : 'w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white'

  const pendentes = useMemo(() => {
    return CAMPOS_COLETA_SEGURO_DEFESO.filter((k) => !String(dados[k] || '').trim())
  }, [dados])

  function setCampo(key: CampoColetaSeguroDefeso, raw: string) {
    let v = raw
    if (key === 'cpf') v = mascaraCPF(v)
    else if (CAMPOS_DATA.has(key)) v = mascaraDataBR(v)
    const next = { ...dados, [key]: v }
    setDados(next)
    onPatch?.(next, clienteId || null)
  }

  return (
    <PeticaoChatCard
      isLight={isLight}
      title="Seguro-Defeso — Pescador Ribeirinho Rural"
      subtitle={prompt}
      done={done}
    >
      {!done && (
        <>
          <div className="space-y-3">
            <div>
              <label
                className="block text-[11px] font-semibold mb-1"
                style={{ color: isLight ? '#555' : '#aaa' }}
              >
                Cliente (cadastro ou nome/CPF)
              </label>
              <ClienteCombobox
                value={clienteId}
                onChange={(id) => {
                  setClienteId(id)
                  onPatch?.(dados, id || null)
                }}
                isLight={isLight}
                allowNone
                noneLabel="Sem cadastro — digitar nome/CPF"
                allowCreate
              />
            </div>

            {(
              [
                'nome',
                'cpf',
                'subsecao_judiciaria',
                'protocolo',
                'der',
                'data_indeferimento',
              ] as const
            ).map((key) => (
              <div key={key}>
                <label
                  className="block text-[11px] font-semibold mb-1"
                  style={{ color: isLight ? '#555' : '#aaa' }}
                >
                  {labelCampoColetaSeguroDefeso(key)}
                  {!String(dados[key] || '').trim() ? (
                    <span className="ml-1 font-normal opacity-70">[PENDENTE]</span>
                  ) : null}
                </label>
                <input
                  className={inputCls}
                  value={dados[key] || ''}
                  placeholder={
                    CAMPOS_DATA.has(key) ? 'DD/MM/AAAA' : key === 'cpf' ? '000.000.000-00' : ''
                  }
                  inputMode={
                    key === 'cpf' || CAMPOS_DATA.has(key) ? 'numeric' : undefined
                  }
                  maxLength={key === 'cpf' ? 14 : CAMPOS_DATA.has(key) ? 10 : undefined}
                  onChange={(e) => setCampo(key, e.target.value)}
                />
              </div>
            ))}

            <div>
              <label
                className="block text-[11px] font-semibold mb-1"
                style={{ color: isLight ? '#555' : '#aaa' }}
              >
                {labelCampoColetaSeguroDefeso('houve_recurso')}
                {!String(dados.houve_recurso || '').trim() ? (
                  <span className="ml-1 font-normal opacity-70">[PENDENTE]</span>
                ) : null}
              </label>
              <select
                className={inputCls}
                value={dados.houve_recurso || ''}
                onChange={(e) => setCampo('houve_recurso', e.target.value)}
              >
                <option value="">Selecione</option>
                <option value="sim">Sim</option>
                <option value="nao">Não</option>
              </select>
            </div>
          </div>

          {pendentes.length > 0 && (
            <p className="text-[11px]" style={{ color: isLight ? '#888' : '#999' }}>
              Campos vazios serão enviados como [PENDENTE] ao abrir o formulário.
            </p>
          )}

          <button
            type="button"
            className="w-full h-10 rounded-xl text-sm font-bold"
            style={{ background: '#D4AF37', color: '#18213A' }}
            onClick={() =>
              onAbrirFormularioCompleto({
                dados,
                clienteId: clienteId || null,
              })
            }
          >
            Gerar peça › Seguro-Defeso
          </button>
        </>
      )}
      {done && (
        <span>
          Formulário Seguro-Defeso
          {dados.nome ? ` · ${dados.nome}` : ''}
        </span>
      )}
    </PeticaoChatCard>
  )
}

export function DesambiguarSeguroCard({
  isLight,
  prompt,
  done = false,
  escolhido,
  onEscolher,
}: {
  isLight: boolean
  prompt: string
  done?: boolean
  escolhido?: 'seguro_defeso' | 'seguro_desemprego_clt'
  onEscolher: (opcao: 'seguro_defeso' | 'seguro_desemprego_clt') => void
}) {
  return (
    <PeticaoChatCard
      isLight={isLight}
      title="Qual seguro você precisa?"
      subtitle={prompt}
      done={done}
    >
      {!done && (
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            className="flex-1 min-h-[44px] px-3 py-2.5 rounded-xl text-[12px] font-bold text-left"
            style={{
              background: 'rgba(212,175,55,0.15)',
              border: '1px solid rgba(212,175,55,0.35)',
              color: isLight ? '#18213A' : '#F5F0E6',
            }}
            onClick={() => onEscolher('seguro_defeso')}
          >
            Seguro-Defeso do pescador
          </button>
          <button
            type="button"
            className="flex-1 min-h-[44px] px-3 py-2.5 rounded-xl text-[12px] font-bold text-left"
            style={{
              background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.05)',
              border: `1px solid ${isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.1)'}`,
              color: isLight ? '#555' : '#aaa',
            }}
            onClick={() => onEscolher('seguro_desemprego_clt')}
          >
            {/* TODO-INTEGRACAO: fluxo Seguro-desemprego CLT ainda não existe */}
            Seguro-desemprego CLT
          </button>
        </div>
      )}
      {done && escolhido && (
        <span>
          {escolhido === 'seguro_defeso'
            ? 'Seguro-Defeso do pescador'
            : 'Seguro-desemprego CLT (em breve)'}
        </span>
      )}
    </PeticaoChatCard>
  )
}
