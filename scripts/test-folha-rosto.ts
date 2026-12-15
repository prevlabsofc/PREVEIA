/**
 * Teste da folha de rosto (SD + Salário-Maternidade).
 * Uso: npx tsx scripts/test-folha-rosto.ts
 */

import fs from 'fs'
import PizZip from 'pizzip'
import { fixtureSeguroDefeso } from '../lib/seguro-defeso/fixture-teste'
import {
  CAMINHO_MODELO_FOLHA_ROSTO,
  gerarFolhaRostoDocx,
  modeloFolhaRostoDisponivel,
  textoPlanoFolhaDocx,
  assertUmaPaginaHeuristica,
  compararPartesImutaveisFolha,
} from '../lib/seguro-defeso/folha-rosto-impl'
import {
  PLACEHOLDERS_FOLHA_ROSTO,
  inferirProvasFolha,
  montarValoresFolhaRosto,
  periodosAnterioresInformativos,
  sinteseIndeferimentoAposVirgula,
  TEXTO_SEM_RECURSO,
} from '../lib/seguro-defeso/folha-rosto-valores'
import { extrasFolhaDoForm } from '../lib/seguro-defeso/folha-rosto-entrada'
import {
  conferirTextosFixosFolha,
  gerarFolhaRosto,
  resolverCaminhoModeloFolhaRosto,
} from '../lib/folha-rosto/gerar-folha-rosto'
import { valorCausaSalarioMaternidade } from '../lib/salario-minimo'
import { montarEntregaFolhaRosto } from '../lib/folha-rosto/entregar'
import { nomesArquivosFolha } from '../lib/folha-rosto/posicao'
import { montarConteudoSeguroDefeso } from '../lib/seguro-defeso/montar-conteudo'
import { textoPlanoDeXml } from '../lib/seguro-defeso/docx-xml'
import {
  gerarPeticaoMatrizDocx,
  modeloPeticaoMatrizDisponivel,
} from '../lib/seguro-defeso/peticao-matriz-impl'
import { montarDocxSmRural } from '../lib/peticao-sm-rural-docx'
import { FIXTURE_SM_ANA_LUCIA } from '../lib/fixtures/sm-ana-lucia'

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg)
}

function bodyInnerXml(docXml: string): string {
  return docXml.match(/<w:body[^>]*>([\s\S]*?)<\/w:body>/i)?.[1] || ''
}

function countSectPrInBody(docXml: string): number {
  const body = bodyInnerXml(docXml)
  return (body.match(/<w:sectPr\b/g) || []).length
}

function footersTexto(zip: PizZip): string {
  const paths = Object.keys(zip.files).filter((p) =>
    /^word\/footer\d+\.xml$/i.test(p),
  )
  return paths.map((p) => zip.file(p)?.asText() || '').join('\n')
}

function assertSemLixoTexto(texto: string, rotulo: string) {
  assert(!/\bundefined\b/i.test(texto), `${rotulo}: contém "undefined"`)
  assert(!/\bnull\b/i.test(texto), `${rotulo}: contém "null"`)
  assert(!/{{/.test(texto), `${rotulo}: contém "{{"`)
}

const caminhoModelo = resolverCaminhoModeloFolhaRosto()
assert(modeloFolhaRostoDisponivel(), `Modelo folha não encontrado: ${caminhoModelo}`)

const modeloBuf = fs.readFileSync(caminhoModelo)

const escritorio = {
  nome: 'Escritório Teste Advogados',
  advogados: [
    { nome: 'Advogado Teste', oab: 'OAB/PA nº 00.000' },
    { nome: 'Advogada Teste', oab: 'OAB/PA nº 00.001' },
    { nome: 'Escritório Teste Advogados', oab: 'OAB/MA' },
  ],
  endereco: 'Rua Teste, 100, Centro, Santarém/PA – CEP 68000-000',
  telefones: '(93) 90000-0000',
  email: 'teste@escritorio-teste.example',
  faltantes: [] as string[],
}

// —— Seguro-Defeso (João Teste) ——
const dados = fixtureSeguroDefeso({
  houveRecurso: false,
  variante33: 'A',
  variante34: 'A',
})

const entradaSd = {
  dados,
  escritorio,
  extras: {
    perfilEscolaridade: 'ensino fundamental incompleto',
    sinteseIndeferimentos: 'o benefício foi indeferido em 05/01/2026',
    poderesProcuracao: 'com cláusula ad judicia et extra',
    renunciaExcedente: 'Sim – limite do JEF',
    destaqueContrato: 'Sim – 30% (art. 22, § 4º, EOAB)',
    destaqueContratoPedido: 'Destaque de 30% conforme contrato e pedido',
    provas: {
      rgp: true,
      cei: true,
      reapDaes: false,
      historicoSd: true,
      cnisCtps: true,
      cadUnico: true,
      eleitoralTerritorial: true,
      administrativa: true,
    },
  },
}

const geradoSd = gerarFolhaRostoDocx(entradaSd, { modeloBuffer: modeloBuf })
assert(geradoSd.modeloDisponivel, 'modeloDisponivel=false')
assert(geradoSd.buffer.length > 1000, 'buffer SD muito pequeno')
assert(geradoSd.avisos.every((a) => !a.includes('pendentes')), geradoSd.avisos.join('; '))

const zipSd = new PizZip(geradoSd.buffer)
const docXmlSd = zipSd.file('word/document.xml')?.asText() || ''
const textoSd = textoPlanoFolhaDocx(geradoSd.buffer)
const drawingsSd = (docXmlSd.match(/<w:drawing\b/g) || []).length

assert(drawingsSd >= 1, 'quadro 05 deve manter drawings de checkbox')
assert(Boolean(zipSd.file('word/media/image1.png')), 'image1.png deve permanecer')
assert(!textoSd.includes('REAP 2025 e DAEs'), 'item REAP não apresentado deve ser removido')

const cmpSd = compararPartesImutaveisFolha(modeloBuf, geradoSd.buffer)
assert(cmpSd.ok, `partes imutáveis SD: ${cmpSd.diffs.join(', ')}`)
assert(assertUmaPaginaHeuristica(docXmlSd), 'SD deve permanecer em 1 página (heurística)')

assert(!textoSd.includes('[NOME]'), 'placeholder [NOME] sobrou')
assert(textoSd.includes(TEXTO_SEM_RECURSO), 'texto sem recurso ausente')
assert(textoSd.includes('João Teste'), 'nome da fixture ausente')
assert(textoSd.includes('12/03/1975'), 'nascimento atualizado ausente')
assert(textoSd.includes('941.480.004-21'), 'CPF atualizado ausente')
assert(
  /Parte autora:\s*João Teste/.test(textoSd) &&
    textoSd.includes('12/03/1975') &&
    /CPF:\s*941\.480\.004-21/.test(textoSd),
  'Parte autora deve seguir estrutura matriz (sem nascido em)',
)
assert(!/nascido\s+em/i.test(textoSd), 'não usar nascido em na parte autora')
assert(!/\[[x ]\]/.test(textoSd), 'não deve haver [x]/[ ] textuais')
assert(textoSd.includes('Pescador artesanal ribeirinho rural'), 'perfil masculino sem (a)')
assert(!textoSd.includes('Pescador(a)'), 'perfil não deve ter (a)')
assert(textoSd.includes('o benefício foi indeferido'), 'síntese minúscula após vírgula')

for (const ph of PLACEHOLDERS_FOLHA_ROSTO) {
  assert(!textoSd.includes(`[${ph}]`), `placeholder cru sobrou: [${ph}]`)
}

const fixosSd = conferirTextosFixosFolha(modeloBuf, geradoSd.buffer, 'seguro-defeso')
assert(fixosSd.ok, `textos fixos SD: ${fixosSd.faltando.join(' | ')}`)

const valsNenhum = montarValoresFolhaRosto({
  ...entradaSd,
  dados: { ...dados, periodosBeneficiosAnteriores: 'nenhum' },
  extras: {
    ...entradaSd.extras,
    provas: { ...entradaSd.extras.provas, historicoSd: false },
  },
})
assert(
  valsNenhum.mapa['PERÍODOS ANTERIORES'] === '',
  'períodos "nenhum" não deve gerar [PENDENTE]',
)

const geradoSdSemHist = gerarFolhaRostoDocx(
  {
    ...entradaSd,
    dados: { ...dados, periodosBeneficiosAnteriores: 'nenhum' },
    extras: {
      ...entradaSd.extras,
      provas: { ...entradaSd.extras.provas, historicoSd: false },
    },
  },
  { modeloBuffer: modeloBuf },
)
const txtSemHist = textoPlanoFolhaDocx(geradoSdSemHist.buffer)
assert(
  txtSemHist.includes('não possui concessões anteriores'),
  'SD sem períodos deve usar frase alternativa',
)

// Inferência conservadora + REAP via form
const provasInferidas = inferirProvasFolha(
  dados,
  extrasFolhaDoForm({
    data_reap: '01/02/2025',
    data_daes: '01/03/2025',
  }).provas,
)
assert(provasInferidas.reapDaes, 'inferir REAP/DAEs a partir das datas')

assert(!periodosAnterioresInformativos('nenhum'), '"nenhum" não é período informativo')
assert(
  sinteseIndeferimentoAposVirgula('O benefício foi indeferido') ===
    'o benefício foi indeferido',
  'síntese deve descapitalizar após vírgula',
)

// —— Salário-Maternidade ——
const vcSm = valorCausaSalarioMaternidade('15/03/2025', {
  exigirDataDoFato: true,
})

const entradaSm = {
  tipo: 'salario-maternidade' as const,
  dados: {
    nome: 'Francisca Teste Rural',
    nascimento: '15/03/1995',
    cpf: '529.982.247-25',
    enderecoCompleto:
      'Estrada Vicinal km 3, Povoado Boa Esperança, São Luís/MA, CEP 65000-000',
    subsecaoJudiciariaUf: 'SÃO LUÍS – MA',
    sexo: 'feminino',
    protocolo: '2025.111111.11',
    der: '20/02/2025',
    houveRecurso: false,
    dataIndeferimento: '15/03/2025',
    dibPretendida: '15/03/2025',
    dataParto: '15/03/2025',
    valorCausaFmt: vcSm.totalFmt,
    parcelasFmt: '4 parcelas',
    percentualHonorariosContratuais: 30,
  },
  escritorio: { ...escritorio, advogados: [escritorio.advogados[0]!] },
  extras: {
    perfilEscolaridade: 'ensino fundamental completo',
    poderesProcuracao: 'com cláusula ad judicia et extra',
    renunciaExcedente: 'Sim – limite do JEF',
    destaqueContrato: 'Sim – 30% (art. 22, § 4º, EOAB)',
    destaqueContratoPedido: 'Destaque de 30% conforme contrato e pedido',
    sinteseIndeferimentos: 'o benefício foi indeferido em 15/03/2025',
    circunstanciaSuperveniente: null,
    provas: {
      itr: true,
      autodeclaracao: true,
      cnisCtps: true,
      cadUnico: true,
      certidaoNascimento: true,
      eleitoralTerritorial: true,
      administrativa: true,
    },
  },
}

const geradoSm = gerarFolhaRosto(entradaSm, { modeloBuffer: modeloBuf })
assert(geradoSm.buffer.length > 1000, `folha SM: ${geradoSm.avisos.join('; ')}`)
const textoSm = textoPlanoFolhaDocx(geradoSm.buffer)
const docXmlSm = new PizZip(geradoSm.buffer).file('word/document.xml')?.asText() || ''

assert(textoSm.includes('Segurada especial rural'), 'perfil SM feminino')
assert(textoSm.includes('Instituto Nacional do Seguro Social – INSS'), 'ré SM')
assert(textoSm.includes('DIB pretendida: 15/03/2025'), 'linha DIB SM')
assert(textoSm.includes('Salário-Maternidade'), 'título SM')
assert(!textoSm.includes('Seguro-Defeso'), 'não deve manter título SD')
assert(!textoSm.includes('Fábio Custódio'), '1 advogado → remove 2ª célula')

const cmpSm = compararPartesImutaveisFolha(modeloBuf, geradoSm.buffer)
assert(cmpSm.ok, `partes imutáveis SM: ${cmpSm.diffs.join(', ')}`)
assert(assertUmaPaginaHeuristica(docXmlSm), 'SM 1 página (heurística)')

// —— Entrega capa | separada (SD João) via montarEntregaFolhaRosto ——
assert(modeloPeticaoMatrizDisponivel(), 'matriz petição SD indisponível')
const conteudoSdJoao = montarConteudoSeguroDefeso(dados)
const petSd = gerarPeticaoMatrizDocx(dados, {
  conteudo: conteudoSdJoao,
  escritorio: {
    enderecoRodape: escritorio.endereco,
    telefones: escritorio.telefones,
    email: escritorio.email,
  },
})
assert(petSd.buffer.length > 1000, 'petição SD João pequena')

const nomesJoao = nomesArquivosFolha('João Teste')
const entregaCapa = montarEntregaFolhaRosto({
  posicao: 'capa',
  folhaBuf: geradoSd.buffer,
  peticaoBuf: petSd.buffer,
  nomeBase: 'João Teste',
})
assert(entregaCapa.arquivos.length === 1, 'capa: um arquivo')
assert(
  entregaCapa.arquivos[0]!.nome === nomesJoao.capa,
  'capa: nome do arquivo',
)

const xmlCapa =
  new PizZip(entregaCapa.arquivos[0]!.buffer).file('word/document.xml')?.asText() ||
  ''
assert(countSectPrInBody(xmlCapa) === 2, 'capa: exatamente 2 sectPr no body')
const bodyCapa = bodyInnerXml(xmlCapa)
const sects = [...bodyCapa.matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/gi)].map(
  (m) => m[0],
)
assert(
  sects[1]?.includes('w:pgNumType') &&
    /w:start="1"/.test(sects[1] || ''),
  'capa: seção 2 com pgNumType start=1',
)
const textoCapa = textoPlanoFolhaDocx(entregaCapa.arquivos[0]!.buffer)
assert(textoCapa.includes('FOLHA DE ROSTO PROCESSUAL'), 'capa: folha presente')
assertSemLixoTexto(textoCapa, 'capa combinada')

const zipCapa = new PizZip(entregaCapa.arquivos[0]!.buffer)
const footersCapa = footersTexto(zipCapa)
assert(!/\bNUMPAGES\b/.test(footersCapa), 'capa: sem NUMPAGES nos rodapés da petição')

const entregaSep = montarEntregaFolhaRosto({
  posicao: 'separada',
  folhaBuf: geradoSd.buffer,
  peticaoBuf: petSd.buffer,
  nomeBase: 'João Teste',
})
assert(entregaSep.arquivos.length === 2, 'separada: dois arquivos')
assert(Boolean(entregaSep.zip), 'separada: zip gerado')
const zipSep = new PizZip(entregaSep.zip!)
const zipNames = Object.keys(zipSep.files).filter((k) => !k.endsWith('/'))
assert(zipNames.length === 2, 'separada: zip com 2 entradas')
assert(zipNames.includes(nomesJoao.peticao), 'separada: petição no zip')
assert(zipNames.includes(nomesJoao.folha), 'separada: folha no zip')

const textoPetSep = textoPlanoDeXml(
  new PizZip(petSd.buffer).file('word/document.xml')?.asText() || '',
)
assert(
  !textoPetSep.includes('FOLHA DE ROSTO PROCESSUAL'),
  'separada: petição sem título da folha',
)
const folhaXmlSep =
  new PizZip(geradoSd.buffer).file('word/document.xml')?.asText() || ''
assert(
  !/<w:instrText\b[^>]*>[^<]*\bPAGE\b/i.test(folhaXmlSep),
  'separada: folha sem campo PAGE',
)
assertSemLixoTexto(textoPetSep, 'petição separada')
assertSemLixoTexto(textoSd, 'folha separada')

// —— SM Maria Teste (capa + separada smoke) ——
const entradaSmMaria = {
  ...entradaSm,
  dados: {
    ...entradaSm.dados,
    nome: 'Maria Teste',
  },
}
const geradoSmMaria = gerarFolhaRosto(entradaSmMaria, { modeloBuffer: modeloBuf })
;(async () => {
  const petSmMaria = await montarDocxSmRural({
    text: FIXTURE_SM_ANA_LUCIA,
    adv: {
      name: 'Advogado Teste',
      office_name: escritorio.nome,
      oab_number: '12345',
      oab_uf: 'MA',
      cidade: 'São Luís',
      estado: 'MA',
    },
  })
  assert(Boolean(petSmMaria && petSmMaria.length > 1000), 'petição SM Maria pequena')
  if (!petSmMaria) throw new Error('petição SM Maria nula')

  const smokeCapaSm = montarEntregaFolhaRosto({
    posicao: 'capa',
    folhaBuf: geradoSmMaria.buffer,
    peticaoBuf: petSmMaria,
    nomeBase: 'Maria Teste',
  })
  assert(smokeCapaSm.arquivos[0]!.buffer.length > 2000, 'SM capa: buffer')
  const smokeSepSm = montarEntregaFolhaRosto({
    posicao: 'separada',
    folhaBuf: geradoSmMaria.buffer,
    peticaoBuf: petSmMaria,
    nomeBase: 'Maria Teste',
  })
  assert(Boolean(smokeSepSm.zip && smokeSepSm.zip.length > 2000), 'SM separada: zip')
  const textoSmMaria = textoPlanoFolhaDocx(geradoSmMaria.buffer)
  assert(textoSmMaria.includes('Maria Teste'), 'SM Maria na folha')
  assertSemLixoTexto(textoSmMaria, 'folha SM Maria')

  console.log('OK folha-rosto')
  console.log('- modelo', caminhoModelo)
  console.log('- SD bytes', geradoSd.buffer.length)
  console.log('- SM bytes', geradoSm.buffer.length)
  console.log('- SD pendencias', geradoSd.valores.pendencias.length)
  console.log('- drawings SD', drawingsSd)
})().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})