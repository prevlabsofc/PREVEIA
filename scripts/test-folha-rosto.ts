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

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg)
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

console.log('OK folha-rosto')
console.log('- modelo', caminhoModelo)
console.log('- SD bytes', geradoSd.buffer.length)
console.log('- SM bytes', geradoSm.buffer.length)
console.log('- SD pendencias', geradoSd.valores.pendencias.length)
console.log('- drawings SD', drawingsSd)