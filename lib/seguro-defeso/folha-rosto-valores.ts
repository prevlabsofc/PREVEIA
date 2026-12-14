/**
 * Mapeia os MESMOS dados da petição → placeholders da folha de rosto.
 * Um único objeto de entrada; não cria segundo formulário.
 */

import { PERCENTUAL_HONORARIOS_PADRAO_V3 } from '@/lib/seguro-defeso/constantes'
import type { DadosSeguroDefeso } from '@/lib/seguro-defeso/tipos'
import { calcularValorCausaDefeso } from '@/lib/seguro-defeso/valor-causa'
import { parseDataLocal } from '@/lib/validar-form-peticao'

export const TEXTO_SEM_RECURSO = 'Não houve recurso administrativo' as const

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

/** Idade a partir de DD/MM/AAAA (ou parcial). */
export function calcularIdadeAnos(
  nascimento: string,
  ref: Date = new Date(),
): number | null {
  const m = t(nascimento).match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!m) return null
  const d = Number(m[1])
  const mo = Number(m[2])
  const y = Number(m[3])
  if (!d || !mo || !y) return null
  const nasc = new Date(y, mo - 1, d)
  if (Number.isNaN(nasc.getTime())) return null
  let idade = ref.getFullYear() - nasc.getFullYear()
  const md = ref.getMonth() - nasc.getMonth()
  if (md < 0 || (md === 0 && ref.getDate() < nasc.getDate())) idade -= 1
  return idade >= 0 && idade < 130 ? idade : null
}

function valorOuPendente(
  valor: string,
  nomeCampo: string,
  pendencias: string[],
): string {
  const v = t(valor)
  if (v) return v
  pendencias.push(nomeCampo)
  return pendente(nomeCampo)
}

/** Data válida DD/MM/AAAA; inválida → [PENDENTE], nunca texto cru. */
function valorDataOuPendente(
  valor: string,
  nomeCampo: string,
  pendencias: string[],
): string {
  const v = t(valor)
  if (v && parseDataLocal(v)) return v
  return valorOuPendente('', nomeCampo, pendencias)
}

/**
 * Períodos anteriores vazios ou "nenhum"/"n/a" → sem conteúdo informativo
 * (não montar "concessões em Nenhum…"; deixar [PENDENTE] para o advogado).
 */
export function periodosAnterioresInformativos(raw: string | undefined | null): boolean {
  const v = t(raw)
  if (!v) return false
  const norm = v
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
  if (/^(nenhum|nenhuma|n\/?a|nao|sem)(\b|[\s.,;:]|$)/i.test(norm)) return false
  if (/^sem\s+(beneficio|concess)/i.test(norm)) return false
  return true
}

/** Concordância a partir de nascido/nascida; fallback neutro. */
export function nascidoAParaFolha(nascidoA: string | undefined | null): string {
  const v = t(nascidoA).toLowerCase()
  if (v === 'nascida') return 'nascida'
  if (v === 'nascido') return 'nascido'
  return 'nascido(a)'
}

/**
 * Linha "Parte autora" da folha:
 * "<nome>, nascido(a) em DD/MM/AAAA (N anos), CPF nº …"
 */
export function formatarLinhaParteAutoraFolha(
  d: Pick<DadosSeguroDefeso, 'nome' | 'nascidoA' | 'nascimento' | 'cpf'>,
  mapa: Pick<MapaPlaceholdersFolha, 'NOME' | 'NASCIMENTO' | 'IDADE' | 'CPF'>,
): string {
  const nome = t(mapa.NOME) || t(d.nome) || pendente('NOME')
  const nascido = nascidoAParaFolha(d.nascidoA)
  const nascimento = t(mapa.NASCIMENTO) || t(d.nascimento) || pendente('NASCIMENTO')
  const idadeRaw = t(mapa.IDADE)
  const idade = idadeRaw
    ? /\banos\b/i.test(idadeRaw)
      ? idadeRaw
      : `${idadeRaw} anos`
    : pendente('IDADE')
  const cpf = t(mapa.CPF) || t(d.cpf) || pendente('CPF')
  return `${nome}, ${nascido} em ${nascimento} (${idade}), CPF nº ${cpf}`
}

/** Minúscula inicial para encaixar após vírgula do modelo (sem alterar o .docx). */
export function sinteseIndeferimentoAposVirgula(raw: string): string {
  const v = t(raw)
  if (!v || v.startsWith('[PENDENTE:')) return v
  const first = v.charAt(0)
  const lower = first.toLocaleLowerCase('pt-BR')
  if (first === lower) return v
  return lower + v.slice(1)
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
  const d = entrada.dados
  const x = entrada.extras || {}
  const pendencias: string[] = []
  const vc = calcularValorCausaDefeso({ valorJaRecebido: d.valorJaRecebido })
  const idade = calcularIdadeAnos(d.nascimento)

  const statusRecurso =
    d.houveRecurso === true ? 'sim' : d.houveRecurso === false ? 'nao' : 'pendente'
  const recurso =
    statusRecurso === 'nao'
      ? TEXTO_SEM_RECURSO
      : statusRecurso === 'pendente'
        ? valorOuPendente('', 'houve recurso?', pendencias)
        : valorOuPendente(d.numeroRecurso || '', 'RECURSO', pendencias)
  const dataRecurso =
    statusRecurso === 'nao'
      ? TEXTO_SEM_RECURSO
      : statusRecurso === 'pendente'
        ? valorOuPendente('', 'houve recurso?', pendencias)
        : valorDataOuPendente(d.dataRecurso || '', 'DATA RECURSO', pendencias)
  const dataDecisao =
    statusRecurso === 'nao'
      ? TEXTO_SEM_RECURSO
      : statusRecurso === 'pendente'
        ? valorOuPendente('', 'houve recurso?', pendencias)
        : valorDataOuPendente(
            d.dataDecisaoRecursal || '',
            'DATA DECISÃO RECURSAL',
            pendencias,
          )

  const pctRaw = d.percentualHonorariosContratuais
  const pct =
    pctRaw != null && Number.isFinite(pctRaw) && pctRaw > 0
      ? pctRaw
      : PERCENTUAL_HONORARIOS_PADRAO_V3
  const destaqueDefault = `Sim – ${pct}% (art. 22, § 4º, EOAB)`
  const destaquePedidoDefault = `Destaque de ${pct}% conforme contrato e pedido`

  const mapa: MapaPlaceholdersFolha = {
    'SUBSEÇÃO – UF': valorOuPendente(
      d.subsecaoJudiciariaUf,
      'SUBSEÇÃO – UF',
      pendencias,
    ),
    NOME: valorOuPendente(d.nome, 'NOME', pendencias),
    NASCIMENTO: valorDataOuPendente(d.nascimento, 'NASCIMENTO', pendencias),
    IDADE:
      idade != null
        ? `${idade} anos`
        : valorOuPendente('', 'IDADE', pendencias),
    CPF: valorOuPendente(d.cpf, 'CPF', pendencias),
    'PERFIL DE ESCOLARIDADE': valorOuPendente(
      x.perfilEscolaridade || '',
      'PERFIL DE ESCOLARIDADE',
      pendencias,
    ),
    DOMICÍLIO: valorOuPendente(d.enderecoCompleto, 'DOMICÍLIO', pendencias),
    'VALOR DA CAUSA': vc.saldoFmt,
    PARCELAS: `${vc.parcelas} parcelas`,
    'RENÚNCIA AO EXCEDENTE': valorOuPendente(
      x.renunciaExcedente || 'Sim – limite do JEF',
      'RENÚNCIA AO EXCEDENTE',
      pendencias,
    ),
    'DESTAQUE CONFORME CONTRATO': valorOuPendente(
      x.destaqueContrato || destaqueDefault,
      'DESTAQUE CONFORME CONTRATO',
      pendencias,
    ),
    PROTOCOLO: valorOuPendente(d.protocolo, 'PROTOCOLO', pendencias),
    DER: valorDataOuPendente(d.der, 'DER', pendencias),
    RECURSO: recurso,
    'DATA RECURSO': dataRecurso,
    'DATA INDEFERIMENTO': valorDataOuPendente(
      d.dataIndeferimento,
      'DATA INDEFERIMENTO',
      pendencias,
    ),
    'DATA DECISÃO RECURSAL': dataDecisao,
    'ANO RGP': valorOuPendente(d.anosRgp, 'ANO RGP', pendencias),
    'PERÍODOS ANTERIORES': periodosAnterioresInformativos(
      d.periodosBeneficiosAnteriores,
    )
      ? t(d.periodosBeneficiosAnteriores)
      : valorOuPendente('', 'PERÍODOS ANTERIORES', pendencias),
    'SÍNTESE DOS INDEFERIMENTOS': (() => {
      const raw = t(x.sinteseIndeferimentos || '')
      if (!raw) return valorOuPendente('', 'SÍNTESE DOS INDEFERIMENTOS', pendencias)
      return sinteseIndeferimentoAposVirgula(raw)
    })(),
    'PODERES CONFORME PROCURAÇÃO': valorOuPendente(
      x.poderesProcuracao || '',
      'PODERES CONFORME PROCURAÇÃO',
      pendencias,
    ),
    'DESTAQUE CONFORME CONTRATO E PEDIDO': valorOuPendente(
      x.destaqueContratoPedido || destaquePedidoDefault,
      'DESTAQUE CONFORME CONTRATO E PEDIDO',
      pendencias,
    ),
  }

  for (const f of entrada.escritorio.faltantes) {
    if (!pendencias.includes(`escritório: ${f}`)) {
      pendencias.push(`escritório: ${f}`)
    }
  }

  return {
    mapa,
    pendencias,
    provas: inferirProvasFolha(d, x.provas),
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
  [
    { key: 'rgp', label: 'Registro Geral da Pesca' },
    { key: 'cei', label: 'Cadastro CEI' },
    { key: 'reapDaes', label: 'REAP 2025 e DAEs' },
    { key: 'historicoSd', label: 'Histórico de seguro-defeso' },
    { key: 'cnisCtps', label: 'CNIS e CTPS Digital' },
    { key: 'cadUnico', label: 'Cadastro Único' },
    { key: 'eleitoralTerritorial', label: 'Documentação eleitoral e territorial' },
    { key: 'administrativa', label: 'Documentação administrativa' },
  ]
