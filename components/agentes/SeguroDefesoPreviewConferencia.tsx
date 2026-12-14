'use client'

/**
 * Preview tríplice Seguro-Defeso: petição | folha de rosto | relatório interno.
 * Fluxo: preview → confirmar (só se APTA e sem PENDENTE) → 2 downloads .docx.
 */

import { useCallback, useEffect, useState } from 'react'
import { saveAs } from 'file-saver'
import { PeticaoPreview } from '@/components/peticao/PeticaoPreview'
import type { DadosAdvogadoPeticao, EstiloPeticao } from '@/lib/peticao-export'
import {
  StatusAnimado,
  ETAPAS_GERAR_PETICAO,
  ETAPAS_AVALIACAO_PECA,
} from '@/components/ui/StatusAnimado'
import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import {
  CLASSIFICACAO_APTA,
  relatorioPermiteConfirmacao,
  type RelatorioConferenciaSeguroDefeso,
} from '@/lib/seguro-defeso/conferencia'
import { nomeArquivoPeticaoInicial } from '@/lib/seguro-defeso/nomes'

type Props = {
  text: string
  formData: Record<string, string>
  estilo: EstiloPeticao
  adv: DadosAdvogadoPeticao | null
  isLight?: boolean
  clientName?: string | null
}

type FolhaPreview = {
  htmlPreview: string
  pendencias: string[]
  divergencias: string[]
  fileName?: string
}

export function SeguroDefesoPreviewConferencia({
  text,
  formData,
  estilo,
  adv,
  isLight = false,
  clientName,
}: Props) {
  const [folha, setFolha] = useState<FolhaPreview | null>(null)
  const [folhaErro, setFolhaErro] = useState<string | null>(null)
  const [relatorio, setRelatorio] =
    useState<RelatorioConferenciaSeguroDefeso | null>(null)
  const [relErro, setRelErro] = useState<string | null>(null)
  const [carregandoFolha, setCarregandoFolha] = useState(false)
  const [carregandoRel, setCarregandoRel] = useState(false)
  const [confirmado, setConfirmado] = useState(false)
  const [baixando, setBaixando] = useState(false)
  const [msgDownload, setMsgDownload] = useState<string | null>(null)

  const border = isLight ? 'border-gray-200' : 'border-zinc-700'
  const bg = isLight ? 'bg-white' : 'bg-zinc-900'
  const muted = isLight ? 'text-gray-500' : 'text-zinc-400'

  const atualizarPreview = useCallback(async () => {
    setCarregandoFolha(true)
    setFolhaErro(null)
    setConfirmado(false)
    try {
      const res = await fetch('/api/seguro-defeso/folha-rosto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formData, previewOnly: true }),
      })
      const ct = res.headers.get('content-type') || ''
      if (!ct.includes('application/json')) {
        setFolha(null)
        setFolhaErro(
          `Não consegui montar a folha de rosto agora (HTTP ${res.status}).`,
        )
        return
      }
      const data = (await res.json()) as FolhaPreview & { error?: string }
      if (!res.ok) {
        setFolha(null)
        setFolhaErro(
          data.error ||
            `Não consegui montar a folha de rosto agora (HTTP ${res.status}).`,
        )
        return
      }
      const html = String(data.htmlPreview || '').trim()
      if (!html) {
        setFolha(null)
        setFolhaErro('Prévia da folha de rosto veio vazia')
        return
      }
      setFolha({
        htmlPreview: html,
        pendencias: data.pendencias || [],
        divergencias: data.divergencias || [],
        fileName: data.fileName,
      })
    } catch {
      setFolhaErro('Não consegui montar a folha de rosto agora. Tente de novo.')
    } finally {
      setCarregandoFolha(false)
    }
  }, [formData])

  const atualizarRelatorio = useCallback(async () => {
    setCarregandoRel(true)
    setRelErro(null)
    setConfirmado(false)
    try {
      const res = await fetch('/api/seguro-defeso/relatorio-conferencia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formData }),
      })
      const data = (await res.json()) as {
        relatorio?: RelatorioConferenciaSeguroDefeso
        error?: string
        avisos?: string[]
        semIa?: boolean
        cotaEsgotada?: boolean
      }
      if (!res.ok || !data.relatorio) {
        setRelatorio(null)
        setRelErro(data.error || 'Falha ao gerar relatório de conferência')
        return
      }
      const avisosExtra = [
        ...(data.relatorio.avisos || []),
        ...(data.avisos || []),
      ]
      setRelatorio({
        ...data.relatorio,
        avisos: [...new Set(avisosExtra)],
        sem_ia: data.semIa || data.relatorio.sem_ia,
      })
    } catch {
      setRelErro('Falha de rede ao gerar o relatório')
    } finally {
      setCarregandoRel(false)
    }
  }, [formData])

  useEffect(() => {
    void atualizarPreview()
    void atualizarRelatorio()
  }, [atualizarPreview, atualizarRelatorio])

  const pendencias = folha?.pendencias || []
  const podeConfirmar = relatorioPermiteConfirmacao(relatorio, pendencias)

  async function confirmarEBaixar() {
    if (!podeConfirmar) return
    setBaixando(true)
    setMsgDownload(null)
    try {
      // 1) Petição DOCX
      const petRes = await fetch('/api/gerar-documento-docx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          advogado: adv,
          estilo,
          agentType: AGENT_SEGURO_DEFESO,
          fileName: nomeArquivoPeticaoInicial(
            clientName || formData.nome || 'Cliente',
          ).replace(/\.docx$/i, ''),
        }),
      })
      if (!petRes.ok) {
        throw new Error('Falha ao gerar Petição Inicial (.docx)')
      }
      const petBlob = await petRes.blob()
      const petName =
        petRes.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ||
        nomeArquivoPeticaoInicial(clientName || formData.nome || 'Cliente')
      saveAs(petBlob, petName.endsWith('.docx') ? petName : `${petName}.docx`)

      // 2) Folha DOCX (definitiva)
      const folhaRes = await fetch('/api/seguro-defeso/folha-rosto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formData, previewOnly: false }),
      })
      if (!folhaRes.ok) {
        const err = (await folhaRes.json().catch(() => ({}))) as {
          error?: string
        }
        throw new Error(err.error || 'Falha ao gerar Folha de Rosto (.docx)')
      }
      const folhaBlob = await folhaRes.blob()
      const folhaName =
        folhaRes.headers
          .get('Content-Disposition')
          ?.match(/filename="([^"]+)"/)?.[1] || 'Folha_de_Rosto.docx'
      saveAs(folhaBlob, folhaName)

      setConfirmado(true)
      setMsgDownload(
        'Downloads iniciados: Petição Inicial e Folha de Rosto (o relatório não é baixado).',
      )
    } catch (err) {
      setMsgDownload(
        err instanceof Error ? err.message : 'Falha nos downloads definitivos',
      )
    } finally {
      setBaixando(false)
    }
  }

  return (
    <div className={`mt-4 rounded-lg border ${border} ${bg} p-3 space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          Pré-visualização Seguro-Defeso (petição · folha · relatório interno)
        </h3>
        <button
          type="button"
          className="rounded-md border px-3 py-1.5 text-xs disabled:opacity-50"
          disabled={carregandoFolha || carregandoRel}
          onClick={() => {
            void atualizarPreview()
            void atualizarRelatorio()
          }}
        >
          Atualizar prévia e relatório
        </button>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <section className={`rounded border ${border} p-2 overflow-auto max-h-[480px]`}>
          <h4 className={`text-xs font-medium mb-2 ${muted}`}>Petição</h4>
          <PeticaoPreview
            text={text}
            estilo={estilo}
            adv={adv || {}}
            agentType={AGENT_SEGURO_DEFESO}
          />
        </section>

        <section className={`rounded border ${border} p-2 overflow-auto max-h-[480px]`}>
          <h4 className={`text-xs font-medium mb-2 ${muted}`}>Folha de rosto</h4>
          {carregandoFolha ? (
            <StatusAnimado
              ativo
              variante="inline"
              etapas={ETAPAS_GERAR_PETICAO}
            />
          ) : folhaErro ? (
            <div className="space-y-2">
              <p className="text-xs text-red-500">
                Não foi possível montar a prévia: {folhaErro}
              </p>
              <button
                type="button"
                className="rounded-md border px-2 py-1 text-xs"
                onClick={() => void atualizarPreview()}
              >
                Tentar de novo
              </button>
            </div>
          ) : folha?.htmlPreview ? (
            <div
              className="bg-white text-black rounded p-1"
              dangerouslySetInnerHTML={{ __html: folha.htmlPreview }}
            />
          ) : (
            <div className="space-y-2">
              <p className={`text-xs ${muted}`}>
                Prévia HTML indisponível. Use o download do .docx ou tente de novo.
              </p>
              <button
                type="button"
                className="rounded-md border px-2 py-1 text-xs"
                onClick={() => void atualizarPreview()}
              >
                Tentar de novo
              </button>
            </div>
          )}
          {pendencias.length > 0 ? (
            <ul className="mt-2 text-xs text-amber-700 list-disc pl-4">
              {pendencias.map((p) => (
                <li key={p}>PENDENTE: {p}</li>
              ))}
            </ul>
          ) : null}
          {(folha?.divergencias || []).length > 0 ? (
            <ul className="mt-2 text-xs text-red-600 list-disc pl-4">
              {folha!.divergencias.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className={`rounded border ${border} p-2 overflow-auto max-h-[480px]`}>
          <h4 className={`text-xs font-medium mb-2 ${muted}`}>
            Relatório de Conferência (interno)
          </h4>
          {carregandoRel ? (
            <StatusAnimado
              ativo
              variante="inline"
              etapas={ETAPAS_AVALIACAO_PECA}
            />
          ) : relErro ? (
            <div className="space-y-2">
              <p className="text-xs text-red-500">{relErro}</p>
              <button
                type="button"
                className="rounded-md border px-2 py-1 text-xs"
                onClick={() => void atualizarRelatorio()}
              >
                Tentar de novo
              </button>
            </div>
          ) : relatorio ? (
            <div className="space-y-2 text-xs">
              <p>
                <strong>01 Cadastral:</strong> {relatorio.ponto01_conferencia_cadastral}
              </p>
              <p>
                <strong>02 Documental:</strong>{' '}
                {relatorio.ponto02_conferencia_documental}
              </p>
              <p>
                <strong>03 Entrevista:</strong>{' '}
                {relatorio.ponto03_entrevista_administrativa}
              </p>
              <p>
                <strong>04 Estratégia:</strong> {relatorio.ponto04_estrategia_juridica}
              </p>
              <p>
                <strong>05 Alterações na matriz:</strong>{' '}
                {relatorio.ponto05_alteracoes_na_matriz}
              </p>
              <p>
                <strong>06 Conclusão:</strong> {relatorio.ponto06_conclusao}
              </p>
              <p
                className={
                  relatorio.classificacao === CLASSIFICACAO_APTA
                    ? 'font-semibold text-emerald-700'
                    : 'font-semibold text-amber-700'
                }
              >
                Classificação: {relatorio.classificacao}
              </p>
              {relatorio.sem_ia ? (
                <p className="text-amber-700">
                  Relatório determinístico (sem IA).
                </p>
              ) : null}
              {(relatorio.avisos || []).length > 0 ? (
                <ul className="list-disc pl-4 text-amber-700">
                  {relatorio.avisos!.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          disabled={!podeConfirmar || baixando}
          onClick={() => void confirmarEBaixar()}
          className="rounded-md bg-amber-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          title={
            podeConfirmar
              ? 'Gera e baixa Petição + Folha'
              : 'Só habilita se APTA À REVISÃO FINAL e sem [PENDENTE]'
          }
        >
          {baixando
            ? 'Gerando downloads…'
            : confirmado
              ? 'Geração confirmada'
              : 'Confirmar geração definitiva'}
        </button>
        {!podeConfirmar ? (
          <span className={`text-xs ${muted}`}>
            Confirmação bloqueada enquanto houver PENDENTE, divergência folha↔petição
            ou classificação diferente de {CLASSIFICACAO_APTA}.
          </span>
        ) : null}
      </div>
      {msgDownload ? (
        <p className={`text-xs ${muted}`}>{msgDownload}</p>
      ) : null}
    </div>
  )
}
