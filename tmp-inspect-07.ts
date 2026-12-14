import fs from 'fs'
import PizZip from 'pizzip'
import { reP, textoDoParagrafoXml } from './lib/seguro-defeso/docx-xml'

const xml = new PizZip(fs.readFileSync('templates/Folha_de_Rosto_Padrao.docx'))
  .file('word/document.xml')!
  .asText()
const idx = xml.indexOf('Fernando')
console.log('has tbl before 07', xml.slice(idx - 500, idx).includes('<w:tbl'))
for (const m of xml.matchAll(reP())) {
  const t = textoDoParagrafoXml(m[0])
  if (/Fernando|Fábio|07 —/.test(t)) {
    console.log('---')
    console.log(t.slice(0, 120))
    console.log('in tbl', /tbl/.test(m[0].slice(0, 80)))
  }
}