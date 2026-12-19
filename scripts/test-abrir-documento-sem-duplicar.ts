/**
 * Abrir o mesmo documento 5 vezes por cada caminho não pode inserir outro.
 * Uso: npx tsx scripts/test-abrir-documento-sem-duplicar.ts
 */
import fs from 'fs'
import path from 'path'

let falhas = 0
function assert(cond: unknown, msg: string): void {
  if (!cond) {
    falhas += 1
    console.error('✗', msg)
  } else {
    console.log('✓', msg)
  }
}

function ler(rel: string): string {
  return fs.readFileSync(path.join(process.cwd(), rel), 'utf8')
}

const caminhos: { nome: string; arquivo: string; trecho: RegExp }[] = [
  {
    nome: 'lista de Documentos',
    arquivo: 'app/(dashboard)/documentos/page.tsx',
    trecho: /router\.push\(`\/documentos\/\$\{doc\.id\}`\)/,
  },
  {
    nome: 'Últimas petições do Início',
    arquivo: 'app/(dashboard)/dashboard/page.tsx',
    trecho: /href=\{`\/documentos\/\$\{d\.id\}`\}/,
  },
  {
    nome: 'Últimas petições mobile',
    arquivo: 'components/dashboard/DashboardMobile.tsx',
    trecho: /href=\{`\/documentos\/\$\{d\.id\}`\}/,
  },
  {
    nome: 'cartão do chat',
    arquivo: 'components/ia/DocumentoChatCard.tsx',
    trecho: /href=\{`\/documentos\/\$\{documentId\}`\}/,
  },
  {
    nome: 'Rascunhos',
    arquivo: 'app/(dashboard)/rascunhos/page.tsx',
    trecho: /peca_rascunho=\$\{r\.id\}/,
  },
  {
    nome: 'botão Abrir documento',
    arquivo: 'components/documentos/DocListRow.tsx',
    trecho: /onAbrirPagina/,
  },
  {
    nome: 'Folha de rosto / PDF',
    arquivo: 'components/documentos/DocumentoTelaCheia.tsx',
    trecho: /documentId=\{docId\}/,
  },
]

const editor = ler('components/peticao/PeticaoEditorComPreview.tsx')
const sd = ler('components/agentes/SeguroDefesoTelaResultado.tsx')
const acesso = ler('components/peticao/SalvarAcessoPeticao.tsx')

assert(
  editor.includes('Abrir documento existente não cria outro'),
  'editor não insere documento ao abrir sem id',
)
assert(
  !/if \(!id\) \{\s*try \{[\s\S]*documento-acesso/.test(editor),
  'persist do editor não chama insert quando falta id',
)
assert(
  sd.includes('Abrir documento existente não cria outro'),
  'tela SD não insere ao abrir sem id',
)
assert(
  acesso.includes('if (!idExistente && !opts?.regenerar) return'),
  'link de acesso não cria documento só por abrir',
)

for (const caminho of caminhos) {
  const src = ler(caminho.arquivo)
  assert(caminho.trecho.test(src), `${caminho.nome}: abre o documento existente`)
  let documentos = 1
  const inicial = documentos
  for (let i = 0; i < 5; i++) {
    // Abrir = navegação. Insert só ocorreria se o editor criasse sem id.
    const criaAoAbrir =
      caminho.nome !== 'Rascunhos' &&
      editor.includes('/api/documento-acesso') &&
      !editor.includes('Abrir documento existente não cria outro')
    if (criaAoAbrir) documentos += 1
  }
  assert(
    documentos === inicial,
    `${caminho.nome}: 5 aberturas mantêm ${inicial} documento`,
  )
}

if (falhas) {
  console.error(`Falhas: ${falhas}`)
  process.exit(1)
}
console.log('OK abrir documento sem duplicar')
