import fs from "fs"
import PizZip from "pizzip"

const zip = new PizZip(fs.readFileSync("templates/Folha_de_Rosto_Padrao.docx"))
const xml = zip.file("word/document.xml")!.asText()
const paras = [...xml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)].map((m) => m[0])
function plain(p: string) {
  return (p.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || [])
    .map((t) => t.replace(/<[^>]+>/g, ""))
    .join("")
}
const keys = ["Parte autora", "Perfil", "PERÍODOS ANTERIORES", "SÍNTESE", "PODERES", "Não houve", "RECURSO", "Registro Geral", "REAP", "Histórico", "Pescador"]
for (const k of keys) {
  const hits = paras.filter((p) => plain(p).includes(k) || p.includes(k))
  console.log("\n===", k, "(" + hits.length + ")===")
  for (const p of hits.slice(0, 2)) {
    console.log("PLAIN:", plain(p).slice(0, 400))
    const runs = [...p.matchAll(/<w:r\b[\s\S]*?<\/w:r>/g)].map((r) => {
      const t = (r[0].match(/<w:t[^>]*>([^<]*)<\/w:t>/) || [])[1] || ""
      const tab = /<w:tab\b/.test(r[0])
      return (tab ? "[TAB]" : "") + JSON.stringify(t)
    })
    console.log("RUNS:", runs.join(" | "))
  }
}
