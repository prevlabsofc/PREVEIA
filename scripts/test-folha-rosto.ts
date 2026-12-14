/**
 * Teste da folha de rosto Seguro-Defeso (fixture fictícia).
 * Uso: npx tsx scripts/test-folha-rosto.ts
 *
 * Importa folha-rosto-impl (sem server-only) porque o marcador server-only
 * quebra sob tsx sem --conditions=react-server. Em runtime Next, use
 * `@/lib/seguro-defeso/folha-rosto` (com server-only).
 */

import fs from 'fs'
import PizZip from 'pizzip'
import { fixtureSeguroDefeso } from '../lib/seguro-defeso/fixture-teste'
import {
  CAMINHO_MODELO_FOLHA_ROSTO,
  conferirTextosFixosFolha,
  gerarFolhaRostoDocx,
  modeloFolhaRostoDisponivel,
  textoPlanoFolhaDocx,
} from '../lib/seguro-defeso/folha-rosto-impl'
import {
  PLACEHOLDERS_FOLHA_ROSTO,
  inferirProvasFolha,
  montarValoresFolhaRosto,
  periodosAnterioresInformativos,
  sinteseIndeferimentoAposVirgula,
} from '../lib/seguro-defeso/folha-rosto-valores'
import { extrasFolhaDoForm } from '../lib/seguro-defeso/folha-rosto-entrada'
import { listarCamposQuestionarioFaltantes } from '../lib/seguro-defeso/questionario-gaps'

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg)
}

const dados = fixtureSeguroDefeso({
  houveRecurso: false,
  variante33: 'A',
  variante34: 'A',
})

assert(modeloFolhaRostoDisponivel(), 'Modelo folha não encontrado em assets/modelos')

const modeloBuf = fs.readFileSync(CAMINHO_MODELO_FOLHA_ROSTO)

const entrada = {
  dados,
  escritorio: {
    nome: 'Escritório Teste Advogados',
    advogados: [
      { nome: 'Advogado Teste', oab: 'OAB/PA nº 00.000' },
      { nome: 'Advogada Teste', oab: 'OAB/PA nº 00.001' },
      { nome: 'Escritório Teste Advogados', oab: 'OAB/MA' },
    ],
    endereco:
      'Rua Teste, 100, Centro, Santarém/PA – CEP 68000-000',
    telefones: '(93) 90000-0000',
    email: 'teste@escritorio-teste.example',
    faltantes: [] as string[],
  },
  extras: {
    perfilEscolaridade: 'ensino fundamental incompleto',
    sinteseIndeferimentos: 'O benefício foi indeferido',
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

const gerado = gerarFolhaRostoDocx(entrada, { modeloBuffer: modeloBuf })
assert(gerado.modeloDisponivel, 'modeloDisponivel=false')
assert(gerado.buffer.length > 1000, 'buffer muito pequeno')

const zip = new PizZip(gerado.buffer)
assert(Boolean(zip.file('word/document.xml')), 'document.xml ausente no zip')
const hdr = zip.file('word/header1.xml')?.asText() || ''
assert(hdr.includes('<w:hdr') && hdr.includes('</w:hdr>'), 'header1.xml malformado')
assert(
  !/<w:drawing\b/.test(hdr),
  'header1.xml NÃO deve ter logo/drawing (matriz vazia)',
)

const docXml = zip.file('word/document.xml')?.asText() || ''
const drawings = (docXml.match(/<w:drawing\b/g) || []).length
const texto = textoPlanoFolhaDocx(gerado.buffer)
assert(drawings >= 1, 'quadro 05 deve manter drawings de checkbox')
assert(
  Boolean(zip.file('word/media/image1.png')),
  'image1.png dos checkboxes marcado deve permanecer',
)
assert(
  !zip.file('word/media/image_checkbox_vazio.png'),
  'não deve injetar checkbox vazio — item não apresentado é removido',
)
assert(
  !texto.includes('REAP 2025 e DAEs'),
  'item REAP não apresentado deve ser removido',
)
const hdrModelo = new PizZip(modeloBuf).file('word/header1.xml')?.asText() || ''
assert(hdr === hdrModelo, 'header1.xml deve permanecer byte a byte igual à matriz')
assert(!texto.includes('[NOME]'), 'placeholder [NOME] sobrou')
assert(!texto.includes('[CPF]'), 'placeholder [CPF] sobrou')
assert(!texto.includes('[SUBSEÇÃO – UF]'), 'placeholder [SUBSEÇÃO] sobrou')
assert(
  texto.includes('Não houve recurso administrativo'),
  'texto sem recurso ausente',
)
assert(texto.includes('João Teste'), 'nome da fixture ausente')
assert(
  /Parte autora:\s*João Teste, nascido em 01\/01\/1980 \(\d+ anos\), CPF nº/.test(
    texto,
  ),
  'Parte autora deve estar no formato nome, nascido em data (N anos), CPF nº',
)
assert(!/\[[x ]\]/.test(texto), 'não deve haver [x]/[ ] textuais')
assert(texto.includes('Advogado Teste'), 'bloco 07 deve usar NOME do advogado')
assert(texto.includes('Advogada Teste'), '2º advogado pelo NOME')
assert(!texto.includes('Fernando Custódio'), 'não deve manter texto fixo de outro escritório')
assert(
  !texto.includes('Escritório Teste Advogados'),
  'bloco 07 não deve usar nome do escritório no lugar do advogado',
)
assert(texto.includes('o benefício foi indeferido'), 'síntese deve permanecer minúscula após vírgula')
assert(!/apresentadas,\s*O benefício/.test(texto), 'não capitalizar síntese após vírgula')
assert(!texto.includes('OAB/MA'), 'não deve repetir OAB/UF sem número nem nome do escritório como advogado')

// Inferência conservadora (sem flags explícitas) + REAP via data no form
const provasInferidas = inferirProvasFolha(dados, extrasFolhaDoForm({
  data_reap: '01/02/2025',
  data_daes: '01/03/2025',
}).provas)
assert(provasInferidas.rgp, 'inferir RGP')
assert(provasInferidas.cei, 'inferir CEI')
assert(provasInferidas.reapDaes, 'inferir REAP/DAEs a partir das datas')
assert(provasInferidas.cadUnico, 'inferir CadÚnico')
assert(provasInferidas.cnisCtps, 'inferir CNIS/CTPS')
assert(provasInferidas.eleitoralTerritorial, 'inferir eleitoral')
assert(provasInferidas.administrativa, 'inferir administrativa')

assert(!periodosAnterioresInformativos('nenhum'), '"nenhum" não é período informativo')
assert(!periodosAnterioresInformativos(''), 'vazio não é período informativo')
assert(
  sinteseIndeferimentoAposVirgula('O benefício foi indeferido') ===
    'o benefício foi indeferido',
  'síntese deve descapitalizar após vírgula',
)

const valsNenhum = montarValoresFolhaRosto({
  ...entrada,
  dados: { ...dados, periodosBeneficiosAnteriores: 'nenhum' },
  extras: { ...entrada.extras, provas: undefined },
})
assert(
  valsNenhum.mapa['PERÍODOS ANTERIORES'].startsWith('[PENDENTE:'),
  'períodos "nenhum" → [PENDENTE] para o advogado',
)

// Renúncia: rótulo e valor em linhas separadas (br preservado)
const renunciaPara = [...docXml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)].find((m) =>
  /Renúncia ao excedente/.test(m[0]),
)
assert(Boolean(renunciaPara), 'parágrafo Renúncia ausente')
assert(
  /<w:br\b/.test(renunciaPara![0]),
  'Renúncia deve preservar <w:br/> entre rótulo e valor',
)
assert(
  /Sim – limite do JEF/.test(renunciaPara![0]),
  'valor da renúncia deve estar no parágrafo',
)
// Rótulo e valor em runs distintos (br no meio) — não colapsar tudo no 1º w:t
const renunciaTs = [
  ...renunciaPara![0].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g),
].map((m) => m[1] || '')
assert(
  renunciaTs.some((t) => t === 'Renúncia ao excedente'),
  'rótulo deve permanecer em run próprio',
)
assert(
  renunciaTs.some((t) => t.includes('Sim – limite do JEF')),
  'valor deve estar em run próprio (linha de baixo)',
)
assert(
  !renunciaTs.some((t) => /Renúncia ao excedenteSim/.test(t)),
  'valor não pode colar no rótulo no mesmo run',
)

for (const ph of PLACEHOLDERS_FOLHA_ROSTO) {
  assert(!texto.includes(`[${ph}]`), `placeholder cru sobrou: [${ph}]`)
}

const fixos = conferirTextosFixosFolha(modeloBuf, gerado.buffer)
assert(fixos.ok, `textos fixos alterados: ${fixos.faltando.join(' | ')}`)

console.log('OK folha-rosto')
console.log('- bytes', gerado.buffer.length)
console.log('- pendencias', gerado.valores.pendencias.length)
console.log('- divergencias', gerado.divergencias.length)
console.log('- avisos', gerado.avisos)
console.log('- drawings', drawings)
console.log(
  '- campos questionário faltantes (Anexo §6):',
  listarCamposQuestionarioFaltantes().length,
)
