import fs from 'fs'
import PizZip from 'pizzip'
import { reP, textoDoParagrafoXml } from './lib/seguro-defeso/docx-xml'

const xml = new PizZip(fs.readFileSync('templates/Folha_de_Rosto_Padrao.docx'))
  .file('word/document.xml')!
  .asText()
let i = 0
for (const m of xml.matchAll(reP())) {
  const t = textoDoParagrafoXml(m[0]).trim()
  if (!t) continue
  console.log(String(++i).padStart(3, '0'), t.slice(0, 220))
}