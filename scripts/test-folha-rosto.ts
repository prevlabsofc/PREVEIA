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
import { PLACEHOLDERS_FOLHA_ROSTO } from '../lib/seguro-defeso/folha-rosto-valores'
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
    advogados: [
      { nome: 'Advogado Teste', oab: 'OAB/PA nº 00.000' },
      { nome: 'Advogada Teste', oab: 'OAB/PA nº 00.001' },
    ],
    endereco:
      'Rua Teste, 100, Centro, Santarém/PA – CEP 68000-000',
    telefones: '(93) 90000-0000',
    email: 'teste@escritorio-teste.example',
    faltantes: [] as string[],
  },
  extras: {
    perfilEscolaridade: 'ensino fundamental incompleto',
    sinteseIndeferimentos: 'o benefício foi indeferido',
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

const LOGO_1X1_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

// Sem logo → aviso, não bloqueia
const semLogo = gerarFolhaRostoDocx(entrada, { modeloBuffer: modeloBuf })
assert(semLogo.modeloDisponivel, 'modeloDisponivel=false (sem logo)')
assert(
  semLogo.avisos.some((a) => /logo/i.test(a)),
  'aviso de logo ausente esperado',
)

const gerado = gerarFolhaRostoDocx(entrada, {
  modeloBuffer: modeloBuf,
  logoDataUrl: LOGO_1X1_PNG,
})
assert(gerado.modeloDisponivel, 'modeloDisponivel=false')
assert(gerado.buffer.length > 1000, 'buffer muito pequeno')
assert(
  !gerado.avisos.some((a) => /não cadastrada/i.test(a)),
  'não deveria avisar logo ausente quando data-URL ok',
)

// Zip válido + header/logo
const zip = new PizZip(gerado.buffer)
assert(Boolean(zip.file('word/document.xml')), 'document.xml ausente no zip')
const hdr = zip.file('word/header1.xml')?.asText() || ''
assert(hdr.includes('<w:hdr') && hdr.includes('</w:hdr>'), 'header1.xml malformado')
assert(/<w:drawing\b/.test(hdr), 'logo (drawing) ausente no header1.xml')
assert(
  Boolean(zip.file('word/_rels/header1.xml.rels')),
  'header1.xml.rels ausente',
)
const midiasLogo = Object.keys(zip.files).filter((n) =>
  /^word\/media\/image\d+\.(png|jpeg|jpg)$/i.test(n),
)
assert(midiasLogo.length >= 2, 'esperado image1 (checkbox) + imageN (logo)')
// image1 dos checkboxes preservado
assert(Boolean(zip.file('word/media/image1.png')), 'image1.png dos checkboxes sumiu')

const texto = textoPlanoFolhaDocx(gerado.buffer)
assert(!texto.includes('[NOME]'), 'placeholder [NOME] sobrou')
assert(!texto.includes('[CPF]'), 'placeholder [CPF] sobrou')
assert(!texto.includes('[SUBSEÇÃO – UF]'), 'placeholder [SUBSEÇÃO] sobrou')
assert(
  texto.includes('Não houve recurso administrativo'),
  'texto sem recurso ausente',
)
assert(texto.includes('João Teste'), 'nome da fixture ausente')
assert(texto.includes('[x]'), 'checkbox marcado ausente')
assert(texto.includes('[ ]'), 'checkbox desmarcado (REAP) ausente')
assert(texto.includes('Advogado Teste'), 'bloco 07 deve usar escritório da entrada')
assert(!texto.includes('Fernando Custódio'), 'não deve manter texto fixo de outro escritório')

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
console.log('- midias', midiasLogo.join(', '))
console.log(
  '- campos questionário faltantes (Anexo §6):',
  listarCamposQuestionarioFaltantes().length,
)
for (const c of listarCamposQuestionarioFaltantes()) {
  console.log('  ·', c)
}
