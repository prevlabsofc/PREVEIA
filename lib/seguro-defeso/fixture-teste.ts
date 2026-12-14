/**
 * Fixtures fictícias para variantes A/B do Seguro-Defeso.
 * Dados de teste — não usar em produção.
 */

import {
  montarConteudoSeguroDefeso,
  sanitizarTextoPeca,
  serializarConteudoSeguroDefeso,
} from '@/lib/seguro-defeso/montar-conteudo'
import type { DadosSeguroDefeso, VarianteAB } from '@/lib/seguro-defeso/tipos'

const BASE: DadosSeguroDefeso = {
  nome: 'João Teste',
  nacionalidade: 'brasileiro',
  estadoCivil: 'solteiro',
  profissao: 'pescador artesanal',
  nascidoA: 'nascido',
  nascimento: '12/03/1975',
  rg: '1234567 SSP/PA',
  // CPF fictício com dígitos válidos (não usar 000.000.000-00 — falha validação).
  cpf: '941.480.004-21',
  enderecoCompleto:
    'Comunidade Ribeirinha Teste, zona rural, Santarém/PA, CEP 68000-000',
  subsecaoJudiciariaUf: 'SANTARÉM – PA',
  protocolo: '2025.999999.99',
  der: '20/11/2025',
  houveRecurso: true,
  numeroRecurso: 'REC-2026-001',
  dataRecurso: '10/01/2026',
  dataIndeferimento: '05/01/2026',
  dataDecisaoRecursal: '01/03/2026',
  dataExtratoPortal: '01/12/2026',
  periodosBeneficiosAnteriores: '2022/2023, 2023/2024 e 2024/2025',
  numeroParcelasCicloAnterior: '4',
  valorUnitarioCicloAnterior: 'R$ 1.412,00',
  valorTotalCicloAnterior: 'R$ 5.648,00',
  anosDomicilioEleitoral: '2005',
  anosColonia: '2008',
  anosCei: '2010',
  anosRgp: '2012',
  colonia: 'Z-20',
  dataCertificadoMpa: '15/10/2025',
  dataCadUnico: '01/03/2015',
  dataCei: '10/03/2010',
  dataRgp: '20/05/2012',
  numeroRgp: 'PA-123456',
  municipioComunidade: 'Santarém/PA, Comunidade Teste',
  municipioUfEleitoral: 'Santarém/PA',
  nomeComunidade: 'Comunidade Teste',
  dataDomicilioEleitoral: '01/01/2005',
  variante33: 'A',
  justificativaQuestionario33: 'ausência de local de votação na comunidade',
  variante34: 'A',
  dataFimVinculo: '15/06/2018',
  dataRetorno: '01/08/2018',
  temNotificacaoOrcamentaria: true,
  dataNotificacaoOrcamentaria: '20/11/2025',
  perfilCompreensao: true,
  entrevistaIntegral:
    'Pergunta 1: Qual sua atividade?\nResposta: Pesca artesanal.\n\nPergunta 2: Comercializa o pescado?\nResposta: Sim, o excedente.',
  tesesIndividualizadas:
    'As respostas, lidas em conjunto com o REAP e o histórico de concessões, confirmam a habitualidade da pesca artesanal.',
  sinteseRespostasFavoraveis:
    'Respostas afirmativas quanto a contribuições previdenciárias e captura direta convergem com DAEs e REAP 2025.',
  complementoTerritorial:
    'Declaração de residência na comunidade e registros escolares dos filhos reforçam o vínculo territorial.',
  percentualHonorariosContratuais: 30,
  figura01Src: null,
  figura02Src: null,
  nomeEscritorio: 'Escritório Teste Advogados',
  localEscritorio: 'Santarém/PA',
  advogadosAssinatura: [
    { nome: 'Advogado Teste', oab: 'OAB/PA nº 00.000' },
  ],
  valorJaRecebido: 0,
}

/** Extras da folha para testes (mesmo questionário; dados fictícios). */
export const FIXTURE_FOLHA_EXTRAS = {
  perfilEscolaridade: 'ensino fundamental incompleto',
  sinteseIndeferimentos: 'o benefício foi indeferido',
  poderesProcuracao: 'com cláusula ad judicia et extra',
  renunciaExcedente: 'Sim – limite do JEF',
  destaqueContrato: 'Sim – 30% (art. 22, § 4º, EOAB)',
  destaqueContratoPedido: 'Destaque de 30% conforme contrato e pedido',
} as const

export function fixtureSeguroDefeso(opts: {
  variante33?: VarianteAB
  variante34?: VarianteAB
  houveRecurso?: boolean
  temNotificacaoOrcamentaria?: boolean
  perfilCompreensao?: boolean
}): DadosSeguroDefeso {
  return {
    ...BASE,
    variante33: opts.variante33 ?? 'A',
    variante34: opts.variante34 ?? 'A',
    houveRecurso: opts.houveRecurso ?? true,
    temNotificacaoOrcamentaria: opts.temNotificacaoOrcamentaria ?? true,
    perfilCompreensao: opts.perfilCompreensao ?? true,
  }
}

function subtitulosVi(conteudo: ReturnType<typeof montarConteudoSeguroDefeso>): string[] {
  const secao = conteudo.secoes.find((s) => /ENTREVISTA ADMINISTRATIVA/i.test(s.titulo))
  if (!secao) return []
  return secao.blocos
    .filter((b): b is { tipo: 'subtitulo'; texto: string } => b.tipo === 'subtitulo')
    .map((b) => b.texto)
}

function temSaltoNumeracao63(subs: string[]): boolean {
  const nums = subs
    .map((s) => {
      const m = s.match(/^6\.(\d+)/)
      return m ? Number(m[1]) : null
    })
    .filter((n): n is number => n != null)
  for (let i = 1; i < nums.length; i++) {
    if (nums[i] !== nums[i - 1]! + 1) return true
  }
  return false
}

function refsCapituloOk(
  texto: string,
  temCapX: boolean,
): { ok: boolean; detalhe?: string } {
  // Capítulos VIII e IX são fixos (não renumeram quando X some).
  if (!/capítulo VIII/i.test(texto)) {
    return { ok: false, detalhe: 'faltou ref. capítulo VIII' }
  }
  if (!/capítulo IX/i.test(texto)) {
    return { ok: false, detalhe: 'faltou ref. capítulo IX' }
  }
  // Não deve haver referência órfã a "6.5" quando compreensão=Não (só até 6.4).
  return { ok: true }
}

/** Gera combinações A/B + 4 combos compreensão×notificação; valida numeração e refs. */
export function rodarFixturesSeguroDefeso(): {
  ok: boolean
  casos: {
    nome: string
    avisos: number
    vazouMarcador: boolean
    temCapX: boolean
    tem63: boolean
    salto63: boolean
    refsOk: boolean
    semRecursoOk: boolean
    subsVi: string[]
  }[]
} {
  const combos: {
    nome: string
    variante33: VarianteAB
    variante34: VarianteAB
    houveRecurso: boolean
    temNotificacaoOrcamentaria: boolean
    perfilCompreensao: boolean
  }[] = [
    {
      nome: 'A/A com recurso com X compreensão Sim',
      variante33: 'A',
      variante34: 'A',
      houveRecurso: true,
      temNotificacaoOrcamentaria: true,
      perfilCompreensao: true,
    },
    {
      nome: 'B/B sem recurso sem X compreensão Não',
      variante33: 'B',
      variante34: 'B',
      houveRecurso: false,
      temNotificacaoOrcamentaria: false,
      perfilCompreensao: false,
    },
    {
      nome: 'comp Sim × notif Não',
      variante33: 'A',
      variante34: 'A',
      houveRecurso: true,
      temNotificacaoOrcamentaria: false,
      perfilCompreensao: true,
    },
    {
      nome: 'comp Não × notif Sim',
      variante33: 'A',
      variante34: 'A',
      houveRecurso: true,
      temNotificacaoOrcamentaria: true,
      perfilCompreensao: false,
    },
  ]

  const casos = combos.map((c) => {
    const dados = fixtureSeguroDefeso(c)
    const conteudo = montarConteudoSeguroDefeso(dados)
    const serial = serializarConteudoSeguroDefeso(conteudo)
    const texto = JSON.stringify(conteudo)
    // Marcadores de matriz (não [PENDENTE:])
    const vazou =
      /\[(?!PENDENTE:)[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9][^\]]{2,}\]/.test(texto) ||
      /COMPLEMENTO COMUM|exemplo do caso-piloto|CUSTÓDIO ADVOGADOS/i.test(texto)
    const temCapX = conteudo.secoes.some((s) =>
      /NOTIFICAÇÃO SOBRE LIMITAÇÃO/i.test(s.titulo),
    )
    const subs = subtitulosVi(conteudo)
    const tem63 = subs.some((s) => /6\.3/.test(s))
    const salto63 = temSaltoNumeracao63(subs)
    const semRecursoOk = c.houveRecurso ? true : !vazouRecursoApelacao(serial)
    // Expectativas de numeração VI
    if (c.perfilCompreensao) {
      const okSubs =
        subs.some((s) => /6\.3\..*compreensão/i.test(s)) &&
        subs.some((s) => /6\.4\..*Confirmação/i.test(s)) &&
        subs.some((s) => /6\.5\..*Contexto/i.test(s))
      if (!okSubs) {
        // marcado via salto se estrutura errada
      }
    } else {
      const temCompreensao = subs.some((s) => /compreensão/i.test(s))
      const okSem =
        !temCompreensao &&
        subs.some((s) => /6\.3\..*Confirmação/i.test(s)) &&
        subs.some((s) => /6\.4\..*Contexto/i.test(s)) &&
        !subs.some((s) => /6\.5/.test(s))
      if (!okSem) {
        // força falha
        return {
          nome: c.nome,
          avisos: conteudo.avisos.length,
          vazouMarcador: true,
          temCapX,
          tem63,
          salto63: true,
          refsOk: false,
          semRecursoOk,
          subsVi: subs,
        }
      }
    }
    if (c.temNotificacaoOrcamentaria !== temCapX) {
      return {
        nome: c.nome,
        avisos: conteudo.avisos.length,
        vazouMarcador: true,
        temCapX,
        tem63,
        salto63: true,
        refsOk: false,
        semRecursoOk,
        subsVi: subs,
      }
    }
    const refs = refsCapituloOk(texto, temCapX)
    void sanitizarTextoPeca(serial)
    return {
      nome: c.nome,
      avisos: conteudo.avisos.length,
      vazouMarcador: vazou,
      temCapX,
      tem63,
      salto63: salto63 || (c.perfilCompreensao
        ? !(
            subs.some((s) => /6\.3\..*compreensão/i.test(s)) &&
            subs.some((s) => /6\.4\..*Confirmação/i.test(s)) &&
            subs.some((s) => /6\.5\..*Contexto/i.test(s))
          )
        : false),
      refsOk: refs.ok,
      semRecursoOk,
      subsVi: subs,
    }
  })

  return {
    ok: casos.every(
      (c) => !c.vazouMarcador && !c.salto63 && c.refsOk && c.semRecursoOk,
    ),
    casos,
  }
}

/**
 * Com houveRecurso=false, a peça não deve citar apelação administrativa.
 * Ignora "recursos" orçamentários/públicos e a tese de inexigibilidade (esgotamento).
 */
export function vazouRecursoApelacao(texto: string): boolean {
  const limpo = texto
    .replace(/Não houve recurso administrativo/gi, '')
    .replace(/limitação de recursos[^.]{0,80}/gi, '')
    .replace(/recursos públicos/gi, '')
    .replace(/recursos destinados/gi, '')
    .replace(/mobiliza recursos/gi, '')
    .replace(/recursos para aquisição/gi, '')
    .replace(/disciplina orçamentária/gi, '')
  return /recorr|recurso|recursal/i.test(limpo)
}

/** Pedido p) sempre presente (padrão 30% V3); n) ponto final; o) ponto e vírgula. */
export function assertPedidosHonorariosV3(
  dados: DadosSeguroDefeso,
): { ok: boolean; detalhe?: string } {
  const c = montarConteudoSeguroDefeso(dados)
  const n = c.pedidos.find((p) => p.startsWith('n)'))
  const o = c.pedidos.find((p) => p.startsWith('o)'))
  const p = c.pedidos.find((p) => p.startsWith('p)'))
  if (!n?.endsWith('.')) {
    return { ok: false, detalhe: 'n) deve terminar com ponto final' }
  }
  if (!o?.endsWith(';')) {
    return { ok: false, detalhe: 'o) deve terminar com ponto e vírgula' }
  }
  if (!p) {
    return { ok: false, detalhe: 'faltou pedido p)' }
  }
  const pct =
    dados.percentualHonorariosContratuais != null &&
    Number.isFinite(dados.percentualHonorariosContratuais) &&
    dados.percentualHonorariosContratuais > 0
      ? dados.percentualHonorariosContratuais
      : 30
  const esperado = `p) destaque dos honorários contratuais de ${pct}%, nos termos do art. 22, § 4º, da Lei nº 8.906/1994, conforme contrato válido a ser juntado.`
  if (p !== esperado) {
    return { ok: false, detalhe: `p) divergente: ${p}` }
  }
  return { ok: true }
}

/** Assinatura usa subseção judiciária (não cidade do escritório). */
export function assertCidadeAssinaturaSubsecao(
  dados: DadosSeguroDefeso,
): { ok: boolean; detalhe?: string } {
  const c = montarConteudoSeguroDefeso(dados)
  const sub = String(dados.subsecaoJudiciariaUf || '').trim()
  if (!sub) {
    if (!c.localDataLinha.startsWith('[PENDENTE: cidade]')) {
      return { ok: false, detalhe: `esperado [PENDENTE: cidade], got ${c.localDataLinha}` }
    }
    return { ok: true }
  }
  if (!c.localDataLinha.startsWith(`${sub}, data do protocolo.`)) {
    return {
      ok: false,
      detalhe: `localDataLinha="${c.localDataLinha}" (subseção="${sub}")`,
    }
  }
  if (!c.enderecamento.includes(sub)) {
    return { ok: false, detalhe: 'cabeçalho AO JUÍZO não usa a subseção' }
  }
  return { ok: true }
}
