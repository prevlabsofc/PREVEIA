/**
 * Mapeia os MESMOS dados da petição → placeholders da folha de rosto.
 * Um único objeto de entrada; não cria segundo formulário.
 */

import { entradaGenericaSeguroDefeso } from '@/lib/folha-rosto/adaptador-seguro-defeso'
import { PROVAS_SD } from '@/lib/folha-rosto/config-por-tipo'
import {
  TEXTO_SEM_RECURSO,
  calcularIdadeAnos,
  montarValoresFolha,
  periodosAnterioresInformativos,
  sinteseIndeferimentoAposVirgula,
} from '@/lib/folha-rosto/valores'
import type { DadosSeguroDefeso } from '@/lib/seguro-defeso/tipos'
import { calcularValorCausaDefeso } from '@/lib/seguro-defeso/valor-causa'

export {
  TEXTO_SEM_RECURSO,
  calcularIdadeAnos,
  periodosAnterioresInformativos,
  sinteseIndeferimentoAposVirgula,
}

export const PLACEHOLDERS_FOLHA_ROSTO = [
  'SUBSEÇÃO – UF',
  'NOME',
  'NASCIMENTO',
  'IDADE',
  'CPF',
  'PERFIL DE ESCOLARIDADE',
  'DOMICÍLIO',
  'VALOR DA CAUSA',
  'PARCELAS',
  'RENÚNCIA AO EXCEDENTE',
  'DESTAQUE CONFORME CONTRATO',
  'PROTOCOLO',
  'DER',
  'RECURSO',
  'DATA RECURSO',
  'DATA INDEFERIMENTO',
  'DATA DECISÃO RECURSAL',
  'ANO RGP',
  'PERÍODOS ANTERIORES',
  'SÍNTESE DOS INDEFERIMENTOS',
  'PODERES CONFORME PROCURAÇÃO',
  'DESTAQUE CONFORME CONTRATO E PEDIDO',
] as const

export type NomePlaceholderFolha = (typeof PLACEHOLDERS_FOLHA_ROSTO)[number]

export type ProvasFolhaRosto = {
  rgp: boolean
  cei: boolean
  reapDaes: boolean
  historicoSd: boolean
  cnisCtps: boolean
  cadUnico: boolean
  eleitoralTerritorial: boolean
  administrativa: boolean
}

export type EscritorioFolhaRosto = {
  /** Nome do escritório logado (cabeçalho da prévia; não vai no bloco 07). */
  nome?: string
  advogados: { nome: string; oab: string }[]
  endereco: string
  telefones: string
  email: string
  /** URL da logo do escritório (offices.logo_url); só informativo. */
  logoUrl?: string
  /** Campos do escritório vazios (não inventar). Logo ausente NÃO entra aqui. */
  faltantes: string[]
}

/** Campos extras da folha que vêm do mesmo form (sem 2º formulário). */
export type ExtrasFolhaRosto = {
  perfilEscolaridade?: string
  sinteseIndeferimentos?: string
  poderesProcuracao?: string
  renunciaExcedente?: string
  destaqueContrato?: string
  destaqueContratoPedido?: string
  /** Flags explícitas; se omitidas, inferência conservadora. */
  provas?: Partial<ProvasFolhaRosto>
}

export type EntradaFolhaRosto = {
  dados: DadosSeguroDefeso
  escritorio: EscritorioFolhaRosto
  extras?: ExtrasFolhaRosto
}

export type MapaPlaceholdersFolha = Record<NomePlaceholderFolha, string>

export type ResultadoValoresFolha = {
  mapa: MapaPlaceholdersFolha
  pendencias: string[]
  provas: ProvasFolhaRosto
}

function t(s: string | undefined | null): string {
  return String(s || '').trim()
}

function pendente(nome: string): string {
  return `[PENDENTE: ${nome}]`
}

/**
 * Linha "Parte autora" (estrutura da matriz, sem "nascido em").
 */
export function formatarLinhaParteAutoraFolha(
  d: Pick<DadosSeguroDefeso, 'nome' | 'nascimento' | 'cpf'>,
  mapa: Pick<MapaPlaceholdersFolha, 'NOME' | 'NASCIMENTO' | 'IDADE' | 'CPF'>,
): string {
  const nome = t(mapa.NOME) || t(d.nome) || pendente('NOME')
  const nascimento = t(mapa.NASCIMENTO) || t(d.nascimento) || pendente('NASCIMENTO')
  const idade = t(mapa.IDADE) || pendente('IDADE')
  const cpf = t(mapa.CPF) || t(d.cpf) || pendente('CPF')
  return `${nome}, ${nascimento} (${idade}) e CPF: ${cpf}`
}

/** Inferência conservadora: só marca o que há dado concreto. */
export function inferirProvasFolha(
  d: DadosSeguroDefeso,
  extras?: Partial<ProvasFolhaRosto>,
): ProvasFolhaRosto {
  const base: ProvasFolhaRosto = {
    rgp: Boolean(t(d.numeroRgp) || t(d.dataRgp) || t(d.anosRgp)),
    cei: Boolean(t(d.dataCei) || t(d.anosCei)),
    // REAP/DAEs não têm campo em DadosSeguroDefeso — só via extras (form).
    reapDaes: false,
    historicoSd: periodosAnterioresInformativos(d.periodosBeneficiosAnteriores),
    cnisCtps: Boolean(d.variante34 === 'A' || d.variante34 === 'B'),
    cadUnico: Boolean(t(d.dataCadUnico)),
    eleitoralTerritorial: Boolean(
      t(d.dataDomicilioEleitoral) ||
        t(d.anosDomicilioEleitoral) ||
        t(d.municipioComunidade) ||
        t(d.municipioUfEleitoral),
    ),
    administrativa: Boolean(
      t(d.protocolo) || t(d.dataIndeferimento) || d.figura01Src || d.figura02Src,
    ),
  }
  return {
    rgp: extras?.rgp ?? base.rgp,
    cei: extras?.cei ?? base.cei,
    reapDaes: extras?.reapDaes ?? base.reapDaes,
    historicoSd: extras?.historicoSd ?? base.historicoSd,
    cnisCtps: extras?.cnisCtps ?? base.cnisCtps,
    cadUnico: extras?.cadUnico ?? base.cadUnico,
    eleitoralTerritorial:
      extras?.eleitoralTerritorial ?? base.eleitoralTerritorial,
    administrativa: extras?.administrativa ?? base.administrativa,
  }
}

export function montarValoresFolhaRosto(
  entrada: EntradaFolhaRosto,
): ResultadoValoresFolha {
  const gen = entradaGenericaSeguroDefeso(entrada)
  const provas = inferirProvasFolha(entrada.dados, entrada.extras?.provas)
  const r = montarValoresFolha({
    ...gen,
    extras: { ...gen.extras, provas },
  })
  return {
    mapa: r.mapa as MapaPlaceholdersFolha,
    pendencias: r.pendencias,
    provas,
  }
}

/** Confronta campos-chave folha ↔ petição (mesmo DadosSeguroDefeso). */
export function conferirFolhaComPeticao(
  mapa: MapaPlaceholdersFolha,
  d: DadosSeguroDefeso,
): string[] {
  const divergencias: string[] = []
  const vc = calcularValorCausaDefeso({ valorJaRecebido: d.valorJaRecebido })
  const checar = (rotulo: string, a: string, b: string) => {
    if (t(a) && t(b) && t(a) !== t(b) && !t(a).startsWith('[PENDENTE')) {
      divergencias.push(`${rotulo}: folha="${t(a)}" ≠ petição="${t(b)}"`)
    }
  }
  checar('Nome', mapa.NOME, d.nome)
  checar('CPF', mapa.CPF, d.cpf)
  checar('Subseção', mapa['SUBSEÇÃO – UF'], d.subsecaoJudiciariaUf)
  checar('Valor da causa', mapa['VALOR DA CAUSA'], vc.saldoFmt)
  checar('Protocolo', mapa.PROTOCOLO, d.protocolo)
  checar('DER', mapa.DER, d.der)
  return divergencias
}

export const LABELS_PROVAS_FOLHA: { key: keyof ProvasFolhaRosto; label: string }[] =
  PROVAS_SD as { key: keyof ProvasFolhaRosto; label: string }[]
