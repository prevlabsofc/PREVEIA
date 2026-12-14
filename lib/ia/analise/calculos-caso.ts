/**
 * Cálculos da análise por CÓDIGO (lib/calculos-previdenciarios + base jurídica).
 * A IA recebe os números prontos e não recalcula.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  CHAVES_CALCULO,
  calcularCarencia,
  calcularTempoContribuicao,
  carregarValoresRegras,
  dibAPartirDaDer,
  formatIsoLocal,
  idadeNaDer,
  obterNumero,
  parseDataLocal,
  type VinculoCnis,
} from '@/lib/calculos-previdenciarios'
import type { Database } from '@/lib/supabase/database.types'
import type {
  EntradaAnalise,
  RegraTransicaoAvaliacao,
  ResultadoCalculosAnalise,
} from './tipos'

type Client = SupabaseClient<Database>

function formatBrl(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return 'não disponível na base'
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** Converte "25 anos e 3 meses" / "18 anos" em dias aproximados (30d/mês). */
export function parseTempoContribuicaoDias(texto: string | null | undefined): number | null {
  if (!texto?.trim()) return null
  const t = texto.toLowerCase()
  const anos = /(\d+)\s*anos?/.exec(t)
  const meses = /(\d+)\s*meses?/.exec(t)
  if (!anos && !meses) {
    const soNumero = /^(\d+)\s*$/.exec(t.trim())
    if (soNumero) return Number(soNumero[1]) * 365
    return null
  }
  const a = anos ? Number(anos[1]) : 0
  const m = meses ? Number(meses[1]) : 0
  if (!Number.isFinite(a) || !Number.isFinite(m)) return null
  return a * 365 + m * 30
}

function vinculosDaEntrada(
  entrada: EntradaAnalise,
  der: Date,
): { vinculos: VinculoCnis[]; avisos: string[] } {
  const avisos: string[] = []
  if (entrada.vinculos && entrada.vinculos.length > 0) {
    return { vinculos: entrada.vinculos, avisos }
  }

  const dias = parseTempoContribuicaoDias(entrada.tempoContribuicaoTexto)
  if (dias == null || dias <= 0) {
    avisos.push(
      'Tempo de contribuição não informado de forma numérica — vínculo sintético omitido.',
    )
    return { vinculos: [], avisos }
  }

  const inicio = new Date(der.getTime())
  inicio.setDate(inicio.getDate() - (dias - 1))
  return {
    vinculos: [
      {
        inicio: formatIsoLocal(inicio),
        fim: formatIsoLocal(der),
        rotulo: 'Período informado (sintético)',
        contaCarencia: true,
        contaTempo: true,
      },
    ],
    avisos: [
      'Vínculos derivados do tempo informado no formulário (aproximação). Preferir CNIS real.',
    ],
  }
}

function carenciaExigidaParaBeneficio(
  tipo: string,
  mapa: Readonly<Record<string, number>>,
): { exigida: number | null; chave: string | null } {
  const t = tipo.toLowerCase()
  if (t.includes('incapacidade temporária') || t.includes('auxílio-doença') || t.includes('auxilio-doenca')) {
    return {
      exigida: obterNumero(mapa, CHAVES_CALCULO.carenciaAuxilioDoenca),
      chave: CHAVES_CALCULO.carenciaAuxilioDoenca,
    }
  }
  if (t.includes('salário-maternidade') || t.includes('salario-maternidade')) {
    return {
      exigida: obterNumero(mapa, CHAVES_CALCULO.carenciaSalarioMaternidade),
      chave: CHAVES_CALCULO.carenciaSalarioMaternidade,
    }
  }
  if (t.includes('tempo de contribuição')) {
    return {
      exigida: obterNumero(mapa, CHAVES_CALCULO.carenciaAposentadoriaTempo),
      chave: CHAVES_CALCULO.carenciaAposentadoriaTempo,
    }
  }
  if (t.includes('idade') || t.includes('bpc') || t.includes('loas')) {
    return {
      exigida: obterNumero(mapa, CHAVES_CALCULO.carenciaAposentadoriaIdade),
      chave: CHAVES_CALCULO.carenciaAposentadoriaIdade,
    }
  }
  // Pensão / auxílio-acidente: carência específica pode não estar na base
  return {
    exigida: obterNumero(mapa, CHAVES_CALCULO.carenciaAposentadoriaIdade),
    chave: CHAVES_CALCULO.carenciaAposentadoriaIdade,
  }
}

function avaliarRegrasTransicao(opts: {
  idadeAnos: number | null
  tempoAnos: number
  tempoMeses: number
  sexo: 'M' | 'F' | null
  mapa: Readonly<Record<string, number>>
}): RegraTransicaoAvaliacao[] {
  const { idadeAnos, tempoAnos, tempoMeses, sexo, mapa } = opts
  const idadeHomem = obterNumero(mapa, CHAVES_CALCULO.idadeMinimaAposentadoriaHomem)
  const idadeMulher = obterNumero(mapa, CHAVES_CALCULO.idadeMinimaAposentadoriaMulher)
  const idadeAlvo =
    sexo === 'F' ? idadeMulher : sexo === 'M' ? idadeHomem : idadeHomem ?? idadeMulher

  const pontos = (idadeAnos ?? 0) + tempoAnos + tempoMeses / 12
  const regras: RegraTransicaoAvaliacao[] = []

  regras.push({
    id: 'idade_minima_ec103',
    nome: 'Idade mínima (regra geral EC 103/2019)',
    elegivel:
      idadeAnos != null && idadeAlvo != null ? idadeAnos >= idadeAlvo : null,
    detalhe:
      idadeAlvo == null
        ? 'Idade mínima ausente na base jurídica vigente — cadastre regra.idade.*'
        : idadeAnos == null
          ? 'Data de nascimento ausente'
          : `Idade na DER: ${idadeAnos} anos; exigida: ${idadeAlvo} anos${sexo ? ` (${sexo === 'F' ? 'mulher' : 'homem'})` : ''}`,
  })

  regras.push({
    id: 'pontos_transicao',
    nome: 'Sistema de pontos (transição — estimativa)',
    elegivel: pontos >= 100 ? true : pontos >= 86 ? null : false,
    detalhe: `Pontos aproximados (idade + tempo): ${pontos.toFixed(1)}. Limiares exatos dependem da regra cadastrada na base.`,
  })

  const tempoMinAnos = sexo === 'F' ? 30 : 35
  regras.push({
    id: 'pedagio_estimativa',
    nome: 'Pedágio / tempo (estimativa informativa)',
    elegivel: tempoAnos >= tempoMinAnos ? true : null,
    detalhe: `Tempo computado: ${tempoAnos}a ${tempoMeses % 12}m. Referência clássica pré-reforma: ${tempoMinAnos} anos${sexo ? ` (${sexo === 'F' ? 'mulher' : 'homem'})` : ' (homem=35 / mulher=30)'}. Confirmar pedágio na base vigente.`,
  })

  return regras
}

function estimarValorMensal(opts: {
  tipoBeneficio: string
  rendaFamiliar: number | null
  salarioMinimo: number | null
  tetoInss: number | null
}): number | null {
  const { tipoBeneficio, rendaFamiliar, salarioMinimo, tetoInss } = opts
  const t = tipoBeneficio.toLowerCase()
  if (t.includes('bpc') || t.includes('loas')) {
    return salarioMinimo
  }
  if (t.includes('salário-maternidade') || t.includes('salario-maternidade')) {
    return salarioMinimo
  }
  if (t.includes('pensão') || t.includes('auxílio') || t.includes('aposentadoria')) {
    // Estimativa conservadora: 1 SM até teto; sem salários de contribuição reais
    if (salarioMinimo == null) return null
    if (rendaFamiliar != null && rendaFamiliar > 0) {
      const base = Math.min(rendaFamiliar, tetoInss ?? rendaFamiliar)
      return Math.max(salarioMinimo, Math.min(base, tetoInss ?? base))
    }
    return salarioMinimo
  }
  return salarioMinimo
}

function mesesEntre(a: Date, b: Date): number {
  const anos = b.getFullYear() - a.getFullYear()
  const meses = b.getMonth() - a.getMonth()
  let total = anos * 12 + meses
  if (b.getDate() < a.getDate()) total -= 1
  return Math.max(0, total)
}

function montarNumerosTexto(r: Omit<ResultadoCalculosAnalise, 'numerosTexto'>): string {
  const linhas: string[] = [
    '=== NÚMEROS CALCULADOS POR CÓDIGO (não recalcular) ===',
    `DER: ${r.der || 'não informada'}`,
    `DIB (a partir da DER): ${r.dib || 'n/a'}`,
    r.idade
      ? `Idade na DER: ${r.idade.anos} anos, ${r.idade.meses} meses, ${r.idade.dias} dias`
      : 'Idade na DER: não calculável (falta nascimento e/ou DER)',
    `Tempo de contribuição: ${r.tempo.anosCompletos} anos (${r.tempo.mesesCompletos} meses completos / ${r.tempo.dias} dias)`,
  ]

  if (r.tempo.detalhePorVinculo.length) {
    linhas.push('Vínculos considerados:')
    for (const v of r.tempo.detalhePorVinculo) {
      linhas.push(
        `  - ${v.rotulo || 'vínculo'}: ${v.inicio} → ${v.fim} (${v.dias} dias)`,
      )
    }
  }

  if (r.carencia) {
    linhas.push(
      `Carência: ${r.carencia.meses} meses computados / ${r.carencia.exigida} exigidos → ${r.carencia.suficiente ? 'SUFICIENTE' : 'INSUFICIENTE'}`,
    )
  } else {
    linhas.push('Carência: não calculada (regra ausente na base ou sem vínculos)')
  }

  linhas.push(`Salário mínimo (base): ${formatBrl(r.salarioMinimo)}`)
  linhas.push(`Teto INSS (base): ${formatBrl(r.tetoInss)}`)
  linhas.push(`Estimativa valor mensal: ${formatBrl(r.estimativaValorMensal)}`)
  if (r.mesesAtrasados != null) {
    linhas.push(
      `Atrasados estimados: ${formatBrl(r.estimativaAtrasados)} (${r.mesesAtrasados} meses desde a DER)`,
    )
  }

  linhas.push('Regras de transição / elegibilidade (código):')
  for (const reg of r.regrasTransicao) {
    const flag =
      reg.elegivel === true ? 'OK' : reg.elegivel === false ? 'NÃO' : '?'
    linhas.push(`  [${flag}] ${reg.nome}: ${reg.detalhe}`)
  }

  if (r.avisos.length) {
    linhas.push('Avisos do cálculo:')
    for (const a of r.avisos) linhas.push(`  - ${a}`)
  }

  return linhas.join('\n')
}

/** Executa todos os cálculos do caso. */
export async function calcularAnaliseCaso(
  entrada: EntradaAnalise,
  opts?: { client?: Client },
): Promise<ResultadoCalculosAnalise> {
  const avisos: string[] = []

  const derRaw =
    entrada.dataRequerimento?.trim() ||
    formatIsoLocal(new Date())
  const derDt = parseDataLocal(derRaw)
  if (!derDt) {
    avisos.push('DER inválida — usando data de hoje.')
  }
  const der = derDt || new Date()
  const derIso = formatIsoLocal(der)
  const dib = dibAPartirDaDer(der)

  const { mapa, error } = await carregarValoresRegras({
    client: opts?.client,
    dataCaso: derIso,
    sexo: entrada.sexo ?? null,
  })
  if (error) avisos.push(`Base de valores/regras: ${error}`)

  const { vinculos, avisos: avisosV } = vinculosDaEntrada(entrada, der)
  avisos.push(...avisosV)

  const tempo = calcularTempoContribuicao(vinculos, der)
  const idade = entrada.dataNascimento
    ? idadeNaDer(entrada.dataNascimento, der)
    : null

  const { exigida, chave } = carenciaExigidaParaBeneficio(entrada.tipoBeneficio, mapa)
  let carencia = null
  if (exigida != null) {
    carencia = calcularCarencia(vinculos, der, exigida)
  } else if (chave) {
    avisos.push(`Carência "${chave}" ausente na base jurídica vigente.`)
  }

  const salarioMinimo = obterNumero(mapa, CHAVES_CALCULO.salarioMinimo)
  const tetoInss = obterNumero(mapa, CHAVES_CALCULO.tetoInss)
  if (salarioMinimo == null) avisos.push('valor.salario_minimo ausente na base vigente.')
  if (tetoInss == null) avisos.push('valor.teto_inss ausente na base vigente.')

  const regrasTransicao = avaliarRegrasTransicao({
    idadeAnos: idade?.anos ?? null,
    tempoAnos: tempo.anosCompletos,
    tempoMeses: tempo.mesesCompletos,
    sexo: entrada.sexo ?? null,
    mapa,
  })

  const estimativaValorMensal = estimarValorMensal({
    tipoBeneficio: entrada.tipoBeneficio,
    rendaFamiliar: entrada.rendaFamiliar ?? null,
    salarioMinimo,
    tetoInss,
  })

  const hoje = new Date()
  const mesesAtrasados = mesesEntre(der, hoje)
  const estimativaAtrasados =
    estimativaValorMensal != null && mesesAtrasados > 0
      ? estimativaValorMensal * mesesAtrasados
      : estimativaValorMensal != null && mesesAtrasados === 0
        ? 0
        : null

  const parcial: Omit<ResultadoCalculosAnalise, 'numerosTexto'> = {
    idade,
    tempo,
    carencia,
    regrasTransicao,
    estimativaValorMensal,
    estimativaAtrasados,
    mesesAtrasados,
    salarioMinimo,
    tetoInss,
    dib,
    der: derIso,
    avisos,
  }

  return { ...parcial, numerosTexto: montarNumerosTexto(parcial) }
}
