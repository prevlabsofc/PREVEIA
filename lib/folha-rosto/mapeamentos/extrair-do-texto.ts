/**
 * Extrai campos da folha a partir do texto da petição (modelos pessoais / chat livre).
 * Não inventa: o que não estiver no texto vira [COMPLETAR].
 */

import type {
  EntradaFolhaRostoGenerica,
  EscritorioFolhaRosto,
  TipoFolhaRosto,
} from '@/lib/folha-rosto/tipos'
import { normalizarTipoFolha } from '@/lib/folha-rosto/config-por-tipo'

function completar(campo: string): string {
  return `[COMPLETAR: ${campo}]`
}

function achar(texto: string, re: RegExp): string {
  const m = texto.match(re)
  return m?.[1]?.trim() || ''
}

export function extrairEntradaFolhaDoTexto(opts: {
  textoPeticao: string
  agentKey?: string
  escritorio: EscritorioFolhaRosto
  tipo?: TipoFolhaRosto
}): EntradaFolhaRostoGenerica {
  const t = String(opts.textoPeticao || '')
  const tipo =
    opts.tipo ||
    normalizarTipoFolha(opts.agentKey || 'aposentadoria')

  const nome =
    achar(
      t,
      /(?:requerente|autor(?:a)?|parte autora)[:\s]+([A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÂÊÔÃÕÇáéíóúâêôãõç' ]{4,80})/,
    ) ||
    achar(t, /\b([A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÂÊÔÃÕÇáéíóúâêôãõç' ]{8,60}),\s*(?:brasileir|inscrit)/i)

  const cpf =
    achar(t, /CPF[:\s]*([\d.\-]{11,18})/i) ||
    achar(t, /\b(\d{3}\.\d{3}\.\d{3}-\d{2})\b/)

  const nascimento =
    achar(t, /nascid[oa]\s+em\s+(\d{1,2}\/\d{1,2}\/\d{2,4})/i) ||
    achar(t, /nascimento[:\s]+(\d{1,2}\/\d{1,2}\/\d{2,4})/i)

  const protocolo =
    achar(t, /\bNB[:\s]*(\d[\d.\/\-]{5,})/i) ||
    achar(t, /protocolo[:\s]*(\d[\d.\/\-]{5,})/i)

  const der =
    achar(t, /\bDER[:\s]*(\d{1,2}\/\d{1,2}\/\d{2,4})/i) ||
    achar(t, /requerimento\s+(?:em|de)\s+(\d{1,2}\/\d{1,2}\/\d{2,4})/i)

  const dataIndeferimento = achar(
    t,
    /indeferid[oa]\s+em\s+(\d{1,2}\/\d{1,2}\/\d{2,4})/i,
  )

  const subsecao = achar(
    t,
    /(?:Subseção|Seção)\s+Judiciária\s+(?:de\s+)?([^.\n]{3,60})/i,
  )

  const sintese =
    achar(
      t,
      /(?:DOS\s+FATOS|SÍNTESE|I\s*[-–—]\s*DOS FATOS)([\s\S]{40,600}?)(?:II\s*[-–—]|DO DIREITO|DA FUNDAMENTAÇÃO)/i,
    ).replace(/\s+/g, ' ').trim()

  return {
    tipo,
    dados: {
      nome: nome || completar('nome'),
      nascimento: nascimento || completar('data de nascimento'),
      cpf: cpf || completar('CPF'),
      enderecoCompleto: completar('endereço'),
      subsecaoJudiciariaUf: subsecao || completar('subseção judiciária'),
      protocolo: protocolo || undefined,
      der: der || completar('DER'),
      dataIndeferimento: dataIndeferimento || undefined,
    },
    escritorio: opts.escritorio,
    extras: {
      sinteseIndeferimentos: sintese || undefined,
      temRequerimentoAdministrativo: true,
    },
  }
}
