/**
 * Gera Peticao_Inicial_Joao_Teste.docx a partir da matriz V3 e confere formatação.
 * Uso: npx tsx scripts/test-peticao-matriz.ts
 */

import fs from 'fs'
import path from 'path'
import PizZip from 'pizzip'
import { fixtureSeguroDefeso } from '../lib/seguro-defeso/fixture-teste'
import { montarConteudoSeguroDefeso } from '../lib/seguro-defeso/montar-conteudo'
import { textoPlanoDeXml } from '../lib/seguro-defeso/docx-xml'
import { nomeArquivoPeticaoInicial } from '../lib/seguro-defeso/folha-rosto-impl'
import {
  PARTES_IMUTAVEIS_DOCX,
  extrairSectPr,
  listarColchetesMaiusculosRestantes,
} from '../lib/seguro-defeso/docx-xml'
import {
  CAMINHO_MODELO_PETICAO_MATRIZ,
  gerarPeticaoMatrizDocx,
  modeloPeticaoMatrizDisponivel,
} from '../lib/seguro-defeso/peticao-matriz-impl'

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg)
}

assert(
  modeloPeticaoMatrizDisponivel(),
  `Matriz V3 ausente: ${CAMINHO_MODELO_PETICAO_MATRIZ}`,
)

const dados = fixtureSeguroDefeso({
  houveRecurso: true,
  variante33: 'A',
  variante34: 'A',
  temNotificacaoOrcamentaria: true,
  perfilCompreensao: true,
})
const conteudo = montarConteudoSeguroDefeso(dados)

const gerado = gerarPeticaoMatrizDocx(dados, {
  conteudo,
  escritorio: {
    enderecoRodape: 'Rua Teste, 100, Centro – Santarém/PA | CEP 68000-000',
    telefones: '(93) 90000-0000',
    email: 'teste@escritorio-teste.example',
  },
})

assert(gerado.modeloDisponivel, 'modeloDisponivel=false')
assert(gerado.buffer.length > 50_000, `buffer pequeno: ${gerado.buffer.length}`)

const zip = new PizZip(gerado.buffer)
const styles = zip.file('word/styles.xml')?.asText() || ''
const docXml = zip.file('word/document.xml')?.asText() || ''
const header = zip.file('word/header1.xml')?.asText() || ''
const footer = zip.file('word/footer1.xml')?.asText() || ''
const numbering = zip.file('word/numbering.xml')
const settings = zip.file('word/settings.xml')
const theme = zip.file('word/theme/theme1.xml')

assert(/Cambria/.test(styles), 'styles.xml deve ter Cambria (herdado da matriz)')
assert(Boolean(numbering), 'numbering.xml deve permanecer')
assert(Boolean(settings), 'settings.xml deve permanecer')
assert(Boolean(theme), 'theme1.xml deve permanecer')
assert(/w:top="1417"/.test(docXml), 'margens 1417 twips')
assert(/w:header="57"/.test(docXml), 'header 57')
assert(/w:footer="249"/.test(docXml), 'footer 249')
assert(/Página/.test(footer), 'rodapé com Página')
// Sem logo no opts → drawing do Custódio removido
assert(!/<w:drawing\b/.test(header), 'sem logo: drawing removido do header')

const modeloZip = new PizZip(fs.readFileSync(CAMINHO_MODELO_PETICAO_MATRIZ))
for (const parte of PARTES_IMUTAVEIS_DOCX) {
  const a = modeloZip.file(parte)?.asText()
  const b = zip.file(parte)?.asText()
  assert(a === b, `parte imutável divergiu: ${parte}`)
}
assert(header !== (modeloZip.file('word/header1.xml')?.asText() || ''), 'header alterado')
assert(footer !== (modeloZip.file('word/footer1.xml')?.asText() || ''), 'footer alterado')
assert(
  extrairSectPr(modeloZip.file('word/document.xml')!.asText()) ===
    extrairSectPr(docXml),
  'sectPr divergiu',
)
assert(listarColchetesMaiusculosRestantes(docXml).length === 0, 'colchetes restantes')
assert(!/w:fill="DCE8F2"/i.test(docXml), 'shd azul residual')
assert(!/w:fill="FFF2CC"/i.test(docXml), 'shd amarelo residual')
assert(!/w:val="1F3B8C"/i.test(docXml), 'cor placeholder 1F3B8C residual')
assert(!/\(a\)/.test(textoPlanoDeXml(docXml)), 'sem (a) no documento')

const plain = textoPlanoDeXml(docXml)
assert(plain.includes('João Teste'), 'nome João Teste')
assert(!/MATRIZ DE APRENDIZAGEM/.test(plain), 'sem linha MATRIZ DE APRENDIZAGEM')
assert(!/Azul:\s*dados concretos/.test(plain), 'sem legenda de cores')
assert(!/\[Selecionar somente/.test(plain), 'sem instrução Selecionar')
assert(!/\[Confirmar o recebimento/.test(plain), 'sem instrução Confirmar')
assert(!/PREV LABS/i.test(plain), 'sem PREV LABS no corpo')
assert((docXml.match(/<w:tbl[\s>]/g) || []).length >= 3, 'tabelas da matriz presentes')

assert(!/\[ANO ELEITORAL\]/.test(plain), 'ANO ELEITORAL preenchido')
assert(!/\[DER\]/.test(plain), 'DER preenchido')
assert(plain.includes('2005'), 'ano eleitoral 2005 na timeline')
assert(plain.includes('20/11/25'), 'DER em dd/mm/aa na timeline 02')
assert(plain.includes('nascido'), 'gênero nascido')
assert(footer.includes('Rua Teste'), 'rodapé com endereço do escritório')

const outDir = path.join(process.cwd(), 'tmp-validacao-matriz')
fs.mkdirSync(outDir, { recursive: true })
const nome = nomeArquivoPeticaoInicial(dados.nome)
const outPath = path.join(outDir, nome)
fs.writeFileSync(outPath, gerado.buffer)

// Copia matriz para comparação lado a lado
fs.copyFileSync(
  CAMINHO_MODELO_PETICAO_MATRIZ,
  path.join(outDir, 'Peticao_Matriz_V3_referencia.docx'),
)

console.log('OK peticao-matriz')
console.log('- bytes', gerado.buffer.length)
console.log('- avisos', gerado.avisos)
console.log('- saida', outPath)
console.log('- tabelas', (docXml.match(/<w:tbl[\s>]/g) || []).length)
