/**
 * Monta placeholders e provas a partir da entrada genérica.
 */

import { PERCENTUAL_HONORARIOS_PADRAO_V3 } from '@/lib/seguro-defeso/constantes'
import { configFolhaPorTipo } from '@/lib/folha-rosto/config-por-tipo'
import type {
  EntradaFolhaRostoGenerica,
  MapaPlaceholdersFolha,
  ProvasFolhaRosto,
  ResultadoValoresFolha,
  TipoFolhaRosto,
} from '@/lib/folha-rosto/tipos'
import { parseDataLocal } from '@/lib/validar-form-peticao'

export const TEXTO_SEM_RECURSO = 'Não houve' as const
export const TEXTO_NAO_SE_APLICA = 'Não se aplica' as const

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

function t(s: string | undefined | null): string {
  return String(s || '').trim()
}

function pendente(nome: string): string {
  // Padrão unificado: [COMPLETAR: …] (legado PENDENTE ainda é reconhecido na UI).
  return `[COMPLETAR: ${nome}]`
}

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

function valorDataOuPendente(
  valor: string,
  nomeCampo: string,
  pendencias: string[],
): string {
  const v = t(valor)
  if (v && parseDataLocal(v)) return v
  return valorOuPendente('', nomeCampo, pendencias)
}

export function periodosAnterioresInformativos(
  raw: string | undefined | null,
): boolean {
  const v = t(raw)
  if (!v) return false
  const norm = v
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
  if (/^(nenhum|nenhuma|n\/?a|nao|sem)(\b|[\s.,;:]|$)/i.test(norm)) return false
  if (/^sem\s+(beneficio|concess)/i.test(norm)) return false
  if (/primeiro pedido|nao registra concess|não registra concess/.test(norm)) {
    return false
  }
  return true
}

export function sinteseIndeferimentoAposVirgula(raw: string): string {
  const v = t(raw)
  if (!v || /^\[(?:PENDENTE|COMPLETAR):/i.test(v)) return v
  const first = v.charAt(0)
  const lower = first.toLocaleLowerCase('pt-BR')
  if (first === lower) return v
  return lower + v.slice(1)
}

export function generoFeminino(d: {
  sexo?: string | null
  nascidoA?: string | null
}): boolean {
  const s = t(d.sexo).toLowerCase()
  if (s === 'f' || s === 'feminino' || s === 'female' || s === 'mulher') {
    return true
  }
  if (s === 'm' || s === 'masculino' || s === 'male' || s === 'homem') {
    return false
  }
  const n = t(d.nascidoA).toLowerCase()
  if (n === 'nascida') return true
  if (n === 'nascido') return false
  return false
}

/** Síntese automática curta para o quadro 04. */
export function montarSinteseIndeferimentoAuto(opts: {
  dataIndeferimento: string
  houveRecurso?: boolean | null
  dataDecisaoRecursal?: string
}): string {
  const di = t(opts.dataIndeferimento)
  if (!di || !parseDataLocal(di)) return ''
  let s = `o benefício foi indeferido em ${di}`
  if (opts.houveRecurso === true) {
    const dr = t(opts.dataDecisaoRecursal)
    if (dr && parseDataLocal(dr)) {
      s += ` e mantido em grau recursal em ${dr}`
    }
  }
  return s
}

function camposRecurso(
  d: EntradaFolhaRostoGenerica['dados'],
  pendencias: string[],
): { recurso: string; dataRecurso: string; dataDecisao: string } {
  const statusRecurso =
    d.houveRecurso === true ? 'sim' : d.houveRecurso === false ? 'nao' : 'pendente'
  if (statusRecurso === 'nao') {
    return {
      recurso: TEXTO_SEM_RECURSO,
      dataRecurso: TEXTO_SEM_RECURSO,
      dataDecisao: TEXTO_SEM_RECURSO,
    }
  }
  if (statusRecurso === 'pendente') {
    const p = valorOuPendente('', 'houve recurso?', pendencias)
    return { recurso: p, dataRecurso: p, dataDecisao: p }
  }
  return {
    recurso: valorOuPendente(d.numeroRecurso || '', 'RECURSO', pendencias),
    dataRecurso: valorDataOuPendente(
      d.dataRecurso || '',
      'DATA RECURSO',
      pendencias,
    ),
    dataDecisao: valorDataOuPendente(
      d.dataDecisaoRecursal || '',
      'DATA DECISÃO RECURSAL',
      pendencias,
    ),
  }
}

function camposAdministrativos(
  entrada: EntradaFolhaRostoGenerica,
  pendencias: string[],
): Pick<
  MapaPlaceholdersFolha,
  'PROTOCOLO' | 'DER' | 'DATA INDEFERIMENTO'
> {
  const cfg = configFolhaPorTipo(entrada.tipo)
  const temAdm =
    entrada.extras?.temRequerimentoAdministrativo ??
    cfg.temRequerimentoAdministrativo
  if (!temAdm) {
    return {
      PROTOCOLO: TEXTO_NAO_SE_APLICA,
      DER: TEXTO_NAO_SE_APLICA,
      'DATA INDEFERIMENTO': valorDataOuPendente(
        entrada.dados.dataIndeferimento || '',
        'DATA INDEFERIMENTO',
        pendencias,
      ),
    }
  }
  return {
    PROTOCOLO: valorOuPendente(
      entrada.dados.protocolo || '',
      'PROTOCOLO',
      pendencias,
    ),
    DER: valorDataOuPendente(entrada.dados.der || '', 'DER', pendencias),
    'DATA INDEFERIMENTO': valorDataOuPendente(
      entrada.dados.dataIndeferimento || '',
      'DATA INDEFERIMENTO',
      pendencias,
    ),
  }
}

export function inferirProvasFolhaGenerica(
  entrada: EntradaFolhaRostoGenerica,
): ProvasFolhaRosto {
  const cfg = configFolhaPorTipo(entrada.tipo)
  const d = entrada.dados
  const x = entrada.extras?.provas || {}
  const base: ProvasFolhaRosto = {}
  for (const item of cfg.provas) {
    base[item.key] = false
  }

  if (entrada.tipo === 'seguro-defeso') {
    Object.assign(base, {
      rgp: Boolean(t(d.anosRgp)),
      cei: false,
      reapDaes: false,
      historicoSd: periodosAnterioresInformativos(
        d.periodosBeneficiosAnteriores,
      ),
      cnisCtps: false,
      cadUnico: false,
      eleitoralTerritorial: false,
      administrativa: Boolean(
        t(d.protocolo) || t(d.dataIndeferimento),
      ),
    })
  }

  if (entrada.tipo === 'salario-maternidade') {
    Object.assign(base, {
      itr: true,
      autodeclaracao: true,
      cnisCtps: true,
      cadUnico: Boolean(t(d.protocolo)),
      certidaoNascimento: Boolean(t(d.dataParto)),
      eleitoralTerritorial: true,
      administrativa: Boolean(
        t(d.protocolo) || t(d.dataIndeferimento),
      ),
    })
  }

  const out: ProvasFolhaRosto = { ...base }
  for (const [k, v] of Object.entries(x)) {
    if (typeof v === 'boolean') out[k] = v
  }
  return out
}

export function montarValoresFolha(
  entrada: EntradaFolhaRostoGenerica,
): ResultadoValoresFolha {
  const d = entrada.dados
  const x = entrada.extras || {}
  const cfg = configFolhaPorTipo(entrada.tipo)
  const pendencias: string[] = []
  const idade = calcularIdadeAnos(d.nascimento)
  const { recurso, dataRecurso, dataDecisao } = camposRecurso(d, pendencias)
  const adm = camposAdministrativos(entrada, pendencias)

  const pctRaw = d.percentualHonorariosContratuais
  const pct =
    pctRaw != null && Number.isFinite(pctRaw) && pctRaw > 0
      ? pctRaw
      : PERCENTUAL_HONORARIOS_PADRAO_V3
  const destaqueDefault = `Sim – ${pct}% (art. 22, § 4º, EOAB)`
  const destaquePedidoDefault = `Destaque de ${pct}% conforme contrato e pedido`

  let sdSemConcessoesAnteriores = false
  let periodosVal = ''
  if (entrada.tipo === 'seguro-defeso') {
    if (periodosAnterioresInformativos(d.periodosBeneficiosAnteriores)) {
      periodosVal = t(d.periodosBeneficiosAnteriores)
    } else {
      sdSemConcessoesAnteriores = true
      periodosVal = ''
    }
  } else {
    periodosVal = periodosAnterioresInformativos(d.periodosBeneficiosAnteriores)
      ? t(d.periodosBeneficiosAnteriores)
      : ''
  }

  const sinteseRaw =
    t(x.sinteseIndeferimentos) ||
    t(x.sintese04) ||
    montarSinteseIndeferimentoAuto({
      dataIndeferimento: d.dataIndeferimento || '',
      houveRecurso: d.houveRecurso,
      dataDecisaoRecursal: d.dataDecisaoRecursal,
    })

  const sintese = sinteseRaw
    ? sinteseIndeferimentoAposVirgula(sinteseRaw)
    : valorOuPendente('', 'SÍNTESE DOS INDEFERIMENTOS', pendencias)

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
    'VALOR DA CAUSA': valorOuPendente(
      d.valorCausaFmt || '',
      'VALOR DA CAUSA',
      pendencias,
    ),
    PARCELAS: valorOuPendente(d.parcelasFmt || '', 'PARCELAS', pendencias),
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
    ...adm,
    RECURSO: recurso,
    'DATA RECURSO': dataRecurso,
    'DATA DECISÃO RECURSAL': dataDecisao,
    'ANO RGP':
      entrada.tipo === 'seguro-defeso'
        ? valorOuPendente(d.anosRgp || '', 'ANO RGP', pendencias)
        : '',
    'PERÍODOS ANTERIORES': periodosVal,
    'SÍNTESE DOS INDEFERIMENTOS': sintese,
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
    const rotulo = `escritório: ${f}`
    if (!pendencias.includes(rotulo)) pendencias.push(rotulo)
  }

  const circ =
    x.circunstanciaSuperveniente !== undefined
      ? x.circunstanciaSuperveniente
      : cfg.circunstanciaSupervenientePadrao ?? null

  return {
    mapa,
    pendencias,
    provas: inferirProvasFolhaGenerica(entrada),
    sdSemConcessoesAnteriores,
    removerCircunstanciaSuperveniente: !t(circ || ''),
  }
}

export function labelsProvasPorTipo(tipo: TipoFolhaRosto) {
  return configFolhaPorTipo(tipo).provas
}