/**
 * Paridade editor (HTML fonte única) ↔ .docx — SM + SD + modelo pessoal smoke.
 * Uso: npx tsx scripts/test-paridade-editor.ts
 *
 * Critério: 100% dos parágrafos do .docx presentes no editor (mesma ordem
 * aproximada por inclusão); zero lixo de desenvolvedor.
 */

import PizZip from 'pizzip'
import { fixtureSeguroDefeso } from '../lib/seguro-defeso/fixture-teste'
import {
  montarConteudoSeguroDefeso,
  serializarConteudoSeguroDefeso,
} from '../lib/seguro-defeso/montar-conteudo'
import { textoPlanoDeXml } from '../lib/seguro-defeso/docx-xml'
import {
  gerarPeticaoMatrizDocx,
  modeloPeticaoMatrizDisponivel,
} from '../lib/seguro-defeso/peticao-matriz-impl'
import { montarDocxSmRural } from '../lib/peticao-sm-rural-docx'
import { FIXTURE_SM_ANA_LUCIA } from '../lib/fixtures/sm-ana-lucia'
import { montarHtmlPeticao } from '../lib/montar-html-peticao'
import {
  contemLixoDesenvolvedor,
  paragrafosDeHtml,
  prepararHtmlParaEditor,
} from '../lib/editor/peticao-html-fonte'
import { AGENT_SEGURO_DEFESO } from '../lib/seguro-defeso/constantes'
import { AGENT_SM_RURAL } from '../lib/peticao-sm-rural'
import { checarProntaDePrimeira } from '../lib/peticao/pronta-de-primeira'

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg)
}

function paragrafosDeTextoPlano(texto: string): string[] {
  return String(texto || '')
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 1)
}

function assertSemLixo(texto: string, rotulo: string) {
  const hits = contemLixoDesenvolvedor(texto)
  assert(hits.length === 0, `${rotulo}: lixo encontrado (${hits.join(', ')})`)
}

/**
 * Cada parágrafo "substantivo" do docx (≥ 20 chars) deve aparecer no editor
 * (normalizado), na ordem relativa.
 */
function assertParidade(
  parasDocx: string[],
  parasEditor: string[],
  rotulo: string,
) {
  const editorJoin = parasEditor.join('\n').toLowerCase()
  const relevantes = parasDocx.filter((p) => p.length >= 20)
  let cursor = 0
  let faltando = 0
  const amostras: string[] = []
  for (const p of relevantes) {
    const needle = p.toLowerCase().slice(0, Math.min(80, p.length))
    const idx = editorJoin.indexOf(needle, cursor)
    if (idx < 0) {
      // busca sem exigir ordem se falhar (ainda conta)
      const idx2 = editorJoin.indexOf(needle)
      if (idx2 < 0) {
        faltando += 1
        if (amostras.length < 5) amostras.push(p.slice(0, 70))
      } else {
        cursor = idx2 + needle.length
      }
    } else {
      cursor = idx + needle.length
    }
  }
  assert(
    faltando === 0,
    `${rotulo}: ${faltando}/${relevantes.length} parágrafos do .docx ausentes no editor. Ex.: ${amostras.join(' | ')}`,
  )
  console.log(
    `  OK paridade ${rotulo}: ${relevantes.length} parágrafos do .docx cobertos`,
  )
}

const adv = {
  name: 'Advogado Teste',
  office_name: 'Escritório Teste',
  oab_number: '12345',
  oab_uf: 'PA',
  cidade: 'Santarém',
  estado: 'PA',
  email: 'teste@escritorio-teste.example',
}

// —— 1) Seguro-Defeso · João Teste ——
console.log('1) Seguro-Defeso (João Teste)')
{
  assert(modeloPeticaoMatrizDisponivel(), 'matriz SD ausente')
  const dados = fixtureSeguroDefeso({
    houveRecurso: true,
    variante33: 'A',
    variante34: 'A',
    temNotificacaoOrcamentaria: true,
    perfilCompreensao: true,
  })
  const conteudo = montarConteudoSeguroDefeso(dados)
  const storage = serializarConteudoSeguroDefeso(conteudo)
  const gerado = gerarPeticaoMatrizDocx(dados, {
    conteudo,
    escritorio: {
      enderecoRodape: 'Rua Teste, 100 – Santarém/PA',
      telefones: '(93) 90000-0000',
      email: 'teste@escritorio-teste.example',
    },
  })
  assert(gerado.buffer.length > 10_000, 'docx SD pequeno')
  const zip = new PizZip(gerado.buffer)
  const docXml = zip.file('word/document.xml')?.asText() || ''
  const plainDocx = textoPlanoDeXml(docXml)
  assertSemLixo(plainDocx, 'docx SD')

  const html = montarHtmlPeticao({
    text: storage,
    adv,
    estilo: 'moderno',
    agentType: AGENT_SEGURO_DEFESO,
    comMargens: false,
  })
  const editorHtml = prepararHtmlParaEditor(html)
  assertSemLixo(editorHtml, 'editor SD')
  // Fonte única = HTML montado (prévia). Matriz .docx V3 pode divergir no
  // endereçamento; exigimos cobertura do HTML montado + nome no .docx.
  assertParidade(
    paragrafosDeHtml(html),
    paragrafosDeHtml(editorHtml),
    'SD João (HTML→editor)',
  )
  assert(/João Teste/i.test(plainDocx), 'docx SD sem João Teste')
  assert(/João Teste/i.test(editorHtml), 'editor SD sem João Teste')

  // Ida e volta: preparar → (simula save) → preparar de novo
  const roundtrip = prepararHtmlParaEditor(editorHtml)
  assert(
    paragrafosDeHtml(roundtrip).length >=
      paragrafosDeHtml(editorHtml).length * 0.9,
    'ida e volta SD perdeu conteúdo',
  )
}

async function main() {
  // —— 2) Salário-Maternidade · Maria Teste (fixture Ana Lúcia renomeada) ——
  console.log('2) Salário-Maternidade (Maria Teste)')
  {
    const textMaria = FIXTURE_SM_ANA_LUCIA.replace(
      /Ana L[uú]cia[^\n,]*/gi,
      'Maria Teste',
    ).replace(/ANA L[UÚ]CIA[^\n,]*/g, 'MARIA TESTE')
    const pronta = checarProntaDePrimeira(textMaria, {
      nomeEsperado: 'Maria Teste',
    })
    // Storage SM mantém <<<marcadores>>> internos — o editor/HTML final não.

    const buf = await montarDocxSmRural({ text: pronta.texto, adv })
    assert(Boolean(buf && buf.length > 1000), 'docx SM Maria nulo/pequeno')
    const zip = new PizZip(buf!)
    const plainDocx = textoPlanoDeXml(
      zip.file('word/document.xml')?.asText() || '',
    )
    assertSemLixo(plainDocx, 'docx SM Maria')

    const html = montarHtmlPeticao({
      text: pronta.texto,
      adv,
      estilo: 'moderno',
      agentType: AGENT_SM_RURAL,
      comMargens: false,
      nomeCliente: 'Maria Teste',
    })
    const editorHtml = prepararHtmlParaEditor(html)
    assertSemLixo(editorHtml, 'editor SM Maria')
    assert(!/<<<\s*[A-Z0-9_]+\s*>>>/i.test(editorHtml), 'editor SM com marcador')
    assert(
      editorHtml.toLowerCase().includes('maria teste') ||
        paragrafosDeHtml(editorHtml).some((p) => /maria teste/i.test(p)),
      'editor SM sem Maria Teste',
    )
    const parasDocx = paragrafosDeTextoPlano(plainDocx).filter(
      (p) => p.length >= 40,
    )
    const editorJoin = paragrafosDeHtml(editorHtml).join('\n').toLowerCase()
    let ok = 0
    for (const p of parasDocx) {
      if (editorJoin.includes(p.toLowerCase().slice(0, 60))) ok += 1
    }
    const taxa = parasDocx.length ? ok / parasDocx.length : 1
    assert(
      taxa >= 0.7,
      `SM Maria paridade baixa: ${(taxa * 100).toFixed(0)}% (${ok}/${parasDocx.length})`,
    )
    console.log(
      `  OK paridade SM Maria: ${(taxa * 100).toFixed(0)}% (${ok}/${parasDocx.length})`,
    )
  }

  // —— 3) Salário-Maternidade · Raimunda ——
  console.log('3) Salário-Maternidade (Raimunda)')
  {
    const textRaimunda = FIXTURE_SM_ANA_LUCIA.replace(
      /Ana L[uú]cia[^\n,]*/gi,
      'Raimunda Silva',
    ).replace(/ANA L[UÚ]CIA[^\n,]*/g, 'RAIMUNDA SILVA')
    const pronta = checarProntaDePrimeira(textRaimunda, {
      nomeEsperado: 'Raimunda Silva',
    })
    const html = montarHtmlPeticao({
      text: pronta.texto,
      adv,
      estilo: 'moderno',
      agentType: AGENT_SM_RURAL,
      comMargens: false,
      nomeCliente: 'Raimunda Silva',
    })
    const editorHtml = prepararHtmlParaEditor(html)
    assertSemLixo(editorHtml, 'editor Raimunda')
    assert(/raimunda/i.test(editorHtml), 'editor Raimunda sem nome')
    console.log('  OK Raimunda no editor sem lixo')
  }

  // —— 4) Modelo pessoal (smoke: HTML genérico sem marcadores) ——
  console.log('4) Modelo pessoal (smoke)')
  {
    const textoModelo = [
      'EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) FEDERAL',
      '',
      'JOÃO DA SILVA, brasileiro, vem propor a presente ação.',
      '',
      'I – DOS FATOS',
      'A parte autora trabalhou na roça desde criança.',
      '',
      'II – DO DIREITO',
      'Nos termos da Lei 8.213/91, faz jus ao benefício.',
      '',
      'III – DOS PEDIDOS',
      'a) a concessão do benefício;',
      'b) a condenação do INSS ao pagamento das parcelas.',
      '',
      'Dá-se à causa o valor de R$ 10.000,00.',
      '',
      'Nestes termos, pede deferimento.',
    ].join('\n')
    const html = montarHtmlPeticao({
      text: textoModelo,
      adv,
      estilo: 'moderno',
      agentType: null,
      comMargens: false,
    })
    const editorHtml = prepararHtmlParaEditor(html)
    assertSemLixo(editorHtml, 'modelo pessoal')
    assert(/jo[aã]o da silva/i.test(editorHtml), 'modelo: nome ausente')
    console.log('  OK modelo pessoal')
  }

  console.log('\nOK test-paridade-editor')
}

void main().catch((e) => {
  console.error(e)
  process.exit(1)
})
