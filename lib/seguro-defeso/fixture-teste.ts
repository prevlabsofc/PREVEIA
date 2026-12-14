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
  nascimento: '01/01/1980',
  rg: '1234567 SSP/PA',
  // CPF fictício com dígitos válidos (não usar 000.000.000-00 — falha validação).
  cpf: '529.982.247-25',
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
  dataCadUnico: '2015',
  dataCei: '10/03/2010',
  dataRgp: '20/05/2012',
  numeroRgp: 'PA-123456',
  municipioComunidade: 'Santarém/PA, Comunidade Teste',
  municipioUfEleitoral: 'Santarém/PA',
  nomeComunidade: 'Comunidade Teste',
  dataDomicilioEleitoral: '2005',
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
  const sec = conteudo.secoes.find((s) => s.id === 'VI')
  if (!sec) return []
  return sec.blocos
    .filter((b) => b.tipo === 'subtitulo')
    .map((b) => b.texto)
}

function temSaltoNumeracaoVi(subs: string[]): boolean {
  const nums = subs
    .map((t) => {
      const m = /^6\.(\d+)\./.exec(t)
      return m ? Number(m[1]) : null
    })
    .filter((n): n is number => n != null)
  for (let i = 1; i < nums.length; i++) {
    if (nums[i] !== nums[i - 1] + 1) return true
  }
  return false
}

function refsCruzadasOk(texto: string, temCapX: boolean): boolean {
  // Capítulos VIII e IX são fixos na matriz
  if (!/capítulo VIII/i.test(texto)) return false
  if (!/capítulo IX/i.test(texto)) return false
  // Não deve citar capítulo X de notificação quando ele foi omitido
  if (!temCapX && /capítulo X\b/i.test(texto) && /notifica/i.test(texto)) {
    return false
  }
  return true
}

/** Gera combinações A/B + 4 combos perfil×notificação; valida numeração e refs. */
export function rodarFixturesSeguroDefeso(): {
  ok: boolean
  casos: {
    nome: string
    avisos: number
    vazouMarcador: boolean
    temCapX: boolean
    tem63: boolean
    saltoVi: boolean
    refsOk: boolean
    pendencias: number
  }[]
} {
  const combosAb: {
    nome: string
    variante33: VarianteAB
    variante34: VarianteAB
    houveRecurso: boolean
    temNotificacaoOrcamentaria: boolean
    perfilCompreensao?: boolean
  }[] = [
    { nome: 'A/A com recurso com X', variante33: 'A', variante34: 'A', houveRecurso: true, temNotificacaoOrcamentaria: true },
    { nome: 'B/B sem recurso sem X', variante33: 'B', variante34: 'B', houveRecurso: false, temNotificacaoOrcamentaria: false },
    { nome: 'A/B com recurso sem X', variante33: 'A', variante34: 'B', houveRecurso: true, temNotificacaoOrcamentaria: false },
    { nome: 'B/A sem recurso com X', variante33: 'B', variante34: 'A', houveRecurso: false, temNotificacaoOrcamentaria: true },
  ]

  const combosPerfilNotif = [
    { nome: 'perfil Sim + notif Sim', perfilCompreensao: true, temNotificacaoOrcamentaria: true },
    { nome: 'perfil Sim + notif Não', perfilCompreensao: true, temNotificacaoOrcamentaria: false },
    { nome: 'perfil Não + notif Sim', perfilCompreensao: false, temNotificacaoOrcamentaria: true },
    { nome: 'perfil Não + notif Não', perfilCompreensao: false, temNotificacaoOrcamentaria: false },
  ]

  const combos = [
    ...combosAb,
    ...combosPerfilNotif.map((c) => ({
      nome: c.nome,
      variante33: 'A' as VarianteAB,
      variante34: 'A' as VarianteAB,
      houveRecurso: true,
      temNotificacaoOrcamentaria: c.temNotificacaoOrcamentaria,
      perfilCompreensao: c.perfilCompreensao,
    })),
  ]

  const casos = combos.map((c) => {
    const dados = fixtureSeguroDefeso(c)
    const conteudo = montarConteudoSeguroDefeso(dados)
    const serial = serializarConteudoSeguroDefeso(conteudo)
    const texto = JSON.stringify(conteudo)
    // Fixture completa: nenhum [PENDENTE] e nenhum marcador de matriz
    const temPendenteIndevido =
      (conteudo.pendencias || []).length > 0 || /\[PENDENTE:/i.test(texto)
    const vazouMarcador =
      /COMPLEMENTO COMUM|exemplo do caso-piloto|CUSTÓDIO ADVOGADOS/i.test(texto) ||
      temPendenteIndevido
    const temCapX = conteudo.secoes.some((s) =>
      /NOTIFICAÇÃO SOBRE LIMITAÇÃO/i.test(s.titulo),
    )
    const subs = subtitulosVi(conteudo)
    const tem63 = subs.some((t) => /6\.3\./.test(t))
    const saltoVi = temSaltoNumeracaoVi(subs)

    // Perfil Não: 6.3 = confirmação; sem 6.5
    let perfilOk = true
    if (c.perfilCompreensao === false) {
      const s63 = subs.find((t) => /^6\.3\./.test(t)) || ''
      const tem65 = subs.some((t) => /^6\.5\./.test(t))
      perfilOk = /Confirmação eletrônica/i.test(s63) && !tem65
    } else if (c.perfilCompreensao === true) {
      const s63 = subs.find((t) => /^6\.3\./.test(t)) || ''
      const s64 = subs.find((t) => /^6\.4\./.test(t)) || ''
      const s65 = subs.find((t) => /^6\.5\./.test(t)) || ''
      perfilOk =
        /compreensão/i.test(s63) &&
        /Confirmação eletrônica/i.test(s64) &&
        /Contexto administrativo/i.test(s65)
    }

    const refsOk = refsCruzadasOk(texto, temCapX) && perfilOk
    // Sanidade: serialização parseável e sem instruções de matriz
    void sanitizarTextoPeca(serial)
    return {
      nome: c.nome,
      avisos: conteudo.avisos.length,
      vazouMarcador,
      temCapX,
      tem63,
      saltoVi,
      refsOk,
      pendencias: (conteudo.pendencias || []).length,
    }
  })

  // Caso extra: campos vazios devem virar [PENDENTE] sem lacuna em branco
  {
    const vazio = fixtureSeguroDefeso({ perfilCompreensao: false })
    vazio.protocolo = ''
    vazio.der = ''
    vazio.colonia = ''
    const c = montarConteudoSeguroDefeso(vazio)
    const texto = JSON.stringify(c)
    const okPend =
      /\[PENDENTE: protocolo\]/i.test(texto) &&
      /\[PENDENTE: DER\]/i.test(texto) &&
      /\[PENDENTE: colônia\]/i.test(texto) &&
      (c.pendencias || []).length >= 3
    casos.push({
      nome: 'vazios → PENDENTE',
      avisos: c.avisos.length,
      vazouMarcador: !okPend,
      temCapX: c.secoes.some((s) => /NOTIFICAÇÃO SOBRE LIMITAÇÃO/i.test(s.titulo)),
      tem63: true,
      saltoVi: false,
      refsOk: okPend,
      pendencias: (c.pendencias || []).length,
    })
  }

  return {
    ok: casos.every((c) => !c.vazouMarcador && !c.saltoVi && c.refsOk),
    casos,
  }
}
