/**
 * Gera contrato com benefício "Salário-Maternidade" e verifica no XML
 * que o texto fica no MESMO parágrafo, sem parágrafos vazios consecutivos.
 *
 * Uso: npx tsx scripts/test-contrato-clausula3.ts
 */

import fs from 'node:fs'
import path from 'node:path'
import PizZip from 'pizzip'
import {
  dadosParaDocxtemplater,
  montarDadosPreenchimento,
} from '../lib/modelos/montar-dados'
import { preencherTemplateDocx } from '../lib/modelos/preencher-docx'

const ROOT = path.resolve(__dirname, '..')
const BENEFICIO = 'Salário-Maternidade'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

function textoPlanoDoParagrafo(pXml: string): string {
  const texts: string[] = []
  const re = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(pXml))) {
    texts.push(m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'))
  }
  return texts.join('')
}

function paragrafos(xml: string): string[] {
  const out: string[] = []
  const re = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml))) out.push(m[0])
  return out
}

function temTexto(pXml: string): boolean {
  return /<w:t[\s>]/.test(pXml)
}

function main() {
  const dados = dadosParaDocxtemplater(
    montarDadosPreenchimento({
      cliente: {
        name: 'Celia Maria Fernandes',
        cpf: '123.456.789-00',
        tipo_beneficio: BENEFICIO,
      },
      office: { nome: 'Custódio', cidade: 'Santarém', uf: 'PA' },
      overrides: { beneficio: BENEFICIO },
    }),
  )

  assert(
    dados['contrato.beneficio'] === BENEFICIO,
    `chave flat contrato.beneficio esperada; got ${String(dados['contrato.beneficio'])}`,
  )

  const files = [
    path.join(ROOT, 'modelos-base/custodio/contrato-honorarios.docx'),
    path.join(ROOT, 'modelos-base/generico/contrato-honorarios.docx'),
  ]

  for (const file of files) {
    assert(fs.existsSync(file), `ausente: ${file}`)
    const filled = preencherTemplateDocx(fs.readFileSync(file), dados)
    const zip = new PizZip(filled)
    const xml = zip.file('word/document.xml')?.asText() || ''
    const paras = paragrafos(xml)

    const alvo = paras.find((p) => /pleiteia-se o benefício de/i.test(textoPlanoDoParagrafo(p)))
    assert(alvo, `${path.basename(path.dirname(file))}: parágrafo da cláusula 3ª não encontrado`)

    const plano = textoPlanoDoParagrafo(alvo)
    assert(
      plano.includes('pleiteia-se o benefício de') && plano.includes(BENEFICIO),
      `${path.basename(path.dirname(file))}: benefício fora do mesmo parágrafo.\nTexto: ${plano}`,
    )
    assert(
      !/_{5,}/.test(plano),
      `${path.basename(path.dirname(file))}: ainda há underscores no lugar do benefício`,
    )

    // Sem dois parágrafos vazios adjacentes no XML (</w:p><w:p>…</w:p> sem texto).
    // Ignora vazios separados por tabela/seção (não são “linhas em branco” seguidas).
    const adjVazios =
      xml.match(
        /<w:p\b[^>]*>(?:(?!<w:t[\s>])[\s\S])*?<\/w:p>\s*<w:p\b[^>]*>(?:(?!<w:t[\s>])[\s\S])*?<\/w:p>/g,
      ) || []
    assert(
      adjVazios.length === 0,
      `${path.basename(path.dirname(file))}: ${adjVazios.length} pares de parágrafos vazios adjacentes`,
    )

    // Na região da cláusula 3ª: nenhum <w:br> entre “benefício de” e o valor.
    assert(
      !/pleiteia-se o benefício de[\s\S]{0,200}<w:br\b/i.test(xml),
      `${path.basename(path.dirname(file))}: quebra <w:br> após “benefício de”`,
    )

    console.log(`OK ${path.relative(ROOT, file)} — mesmo parágrafo + sem vazios extras`)
  }

  console.log('\nCláusula 3ª: benefício na mesma linha em custódio e genérico.')
}

main()
