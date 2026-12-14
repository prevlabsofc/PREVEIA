import fs from 'fs'
import PizZip from 'pizzip'

const xml = new PizZip(fs.readFileSync('templates/Folha_de_Rosto_Padrao.docx'))
  .file('word/document.xml')!
  .asText()
const plain = (xml.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || [])
  .map((t) => t.replace(/<[^>]+>/g, ''))
  .join('')
const ph = [...plain.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1])
console.log('unique placeholders', [...new Set(ph)].sort().join('\n'))
const keys = [
  'Objeto',
  're:',
  'Pedido principal',
  'Circunstância',
  'Concessão',
  'FOLHA',
  '03 —',
  'Não se aplica',
  'Não houve',
  'Requerido',
  'União Federal',
  'INSS',
  'Defeso:',
  'DIB',
]
for (const k of keys) {
  console.log(plain.includes(k) ? 'HAS' : 'MISS', k)
}