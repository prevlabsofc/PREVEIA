/**
 * Validação obrigatória do modo híbrido — caso João Teste + combinações.
 * Uso: npx tsx scripts/validar-matriz-joao.ts
 */
import fs from 'fs'
import path from 'path'
import PizZip from 'pizzip'
import {
  PARTES_IMUTAVEIS_DOCX,
  PARTES_IMUTAVEIS_FOLHA_DOCX,
  extrairSectPr,
  listarColchetesMaiusculosRestantes,
  textoPlanoDeXml,
} from '../lib/seguro-defeso/docx-xml'
import { formatarLinhaAdvogadoAssinatura } from '../lib/seguro-defeso/folha-rosto-entrada'
import { fixtureSeguroDefeso } from '../lib/seguro-defeso/fixture-teste'
import {
  CAMINHO_MODELO_FOLHA_ROSTO,
  gerarFolhaRostoDocx,
  nomeArquivoFolhaRosto,
  nomeArquivoPeticaoInicial,
} from '../lib/seguro-defeso/folha-rosto-impl'
import { montarConteudoSeguroDefeso } from '../lib/seguro-defeso/montar-conteudo'
import {
  AVISO_TESE_LABORAL,
  CAMINHO_MODELO_PETICAO_MATRIZ,
  gerarPeticaoMatrizDocx,
} from '../lib/seguro-defeso/peticao-matriz-impl'
import type { DadosSeguroDefeso } from '../lib/seguro-defeso/tipos'

const outDir = path.join(process.cwd(), 'tmp-validacao-matriz')
fs.mkdirSync(outDir, { recursive: true })

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg)
}

function compararPartesImutaveis(
  modelo: Buffer,
  gerado: Buffer,
  partes: readonly string[] = PARTES_IMUTAVEIS_DOCX,
): { ok: boolean; diffs: string[] } {
  const mat = new PizZip(modelo)
  const ger = new PizZip(gerado)
  const diffs: string[] = []
  for (const parte of partes) {
    const a = mat.file(parte)?.asText()
    const b = ger.file(parte)?.asText()
    if (a == null && b == null) continue
    if (a !== b) diffs.push(parte)
  }
  const sectOk =
    extrairSectPr(mat.file('word/document.xml')!.asText()) ===
    extrairSectPr(ger.file('word/document.xml')!.asText())
  if (!sectOk) diffs.push('sectPr')
  return { ok: diffs.length === 0, diffs }
}

function checarDocXmlLimpo(docXml: string) {
  const rest = listarColchetesMaiusculosRestantes(docXml)
  assert(rest.length === 0, `colchetes restantes: ${rest.join(', ')}`)
  assert(!/w:fill="DCE8F2"/i.test(docXml), 'shd azul residual')
  assert(!/w:fill="FFF2CC"/i.test(docXml), 'shd amarelo residual')
  assert(!/w:val="1F3B8C"/i.test(docXml), 'cor 1F3B8C residual')
  assert(!/\(a\)/.test(textoPlanoDeXml(docXml)), 'sem (a)')
}

const escritorioFolha = {
  nome: 'Escritório Teste Advogados',
  advogados: [
    { nome: 'Kauã Vieira Alves', oab: 'OAB/MA nº 12345' },
    { nome: 'Pedro Primeiro', oab: 'OAB/SP nº 22305-X' },
  ],
  endereco: 'Rua Teste, 100, Centro, Santarém/PA – CEP 68000-000',
  telefones: '(93) 90000-0000',
  email: 'teste@escritorio-teste.example',
  faltantes: [] as string[],
}

const extrasBase = {
  perfilEscolaridade: 'ensino fundamental incompleto',
  sinteseIndeferimentos: 'o benefício foi indeferido',
  poderesProcuracao: 'com cláusula ad judicia et extra',
  renunciaExcedente: 'Sim – limite do JEF',
  destaqueContrato: 'Sim – 30% (art. 22, § 4º, EOAB)',
  destaqueContratoPedido: 'Destaque de 30% conforme contrato e pedido',
  provas: {
    rgp: true,
    cei: true,
    reapDaes: true,
    historicoSd: true,
    cnisCtps: true,
    cadUnico: true,
    eleitoralTerritorial: true,
    administrativa: true,
  },
}

// —— Caso principal João Teste 5 ——
const dados = {
  ...fixtureSeguroDefeso({
    houveRecurso: true,
    variante33: 'A',
    variante34: 'A',
    temNotificacaoOrcamentaria: true,
    perfilCompreensao: true,
  }),
  nome: 'João Teste 5',
  nomeEscritorio: escritorioFolha.nome,
  advogadosAssinatura: escritorioFolha.advogados,
  periodosBeneficiosAnteriores: '2024/2025',
  numeroParcelasCicloAnterior: '4',
  tesesIndividualizadas:
    'A habitualidade da pesca artesanal resulta do REAP 2025 conjugado ao histórico de concessões.\nA inexistência de vínculo urbano contemporâneo é corroborada pelo CNIS e pela CTPS Digital.',
}
const conteudo = montarConteudoSeguroDefeso(dados)

const pet = gerarPeticaoMatrizDocx(dados, {
  conteudo,
  provas: extrasBase.provas,
  escritorio: {
    enderecoRodape: escritorioFolha.endereco,
    telefones: escritorioFolha.telefones,
    email: escritorioFolha.email,
  },
  textoAuxilioTerceiros:
    'Eventual auxílio de familiares na leitura das perguntas é compatível com o perfil de escolaridade.',
})
assert(!pet.bloqueado, `petição bloqueada: ${pet.avisos.join('; ')}`)
assert(pet.buffer.length > 50_000, `buffer petição pequeno: ${pet.buffer.length}`)

const petPath = path.join(outDir, nomeArquivoPeticaoInicial(dados.nome))
try {
  fs.writeFileSync(petPath, pet.buffer)
} catch (e) {
  const alt = path.join(outDir, `Peticao_Inicial_Joao_Teste_${Date.now()}.docx`)
  fs.writeFileSync(alt, pet.buffer)
  console.warn('arquivo bloqueado, gravou em', alt)
}

const modeloPet = fs.readFileSync(CAMINHO_MODELO_PETICAO_MATRIZ)
const cmpPet = compararPartesImutaveis(modeloPet, pet.buffer)
assert(cmpPet.ok, `partes imutáveis petição divergiram: ${cmpPet.diffs.join(', ')}`)

const zipPet = new PizZip(pet.buffer)
const docPet = zipPet.file('word/document.xml')!.asText()
checarDocXmlLimpo(docPet)
const plainPet = textoPlanoDeXml(docPet)
assert(plainPet.includes('João Teste 5'), 'nome João Teste 5')
assert(!/MATRIZ DE APRENDIZAGEM/.test(plainPet), 'banner matriz')
assert(!/PREV LABS/i.test(plainPet), 'PREV LABS')
assert(plainPet.includes('nascido'), 'nascido')
assert(!/\(a\)/.test(plainPet), 'sem (a)')
assert(plainPet.includes('20/11/25'), 'DER dd/mm/aa na timeline')
assert(plainPet.includes('2024/2025'), 'período anterior só o ciclo')
assert(
  !/2024\/2025[^.]*quatro parcelas/i.test(plainPet),
  'campo períodos sem juntar quantidade de parcelas',
)
assert(/recebeu 4 parcelas/i.test(plainPet), 'parcelas no slot NÚMERO DE PARCELAS')
assert(
  plainPet.includes(
    formatarLinhaAdvogadoAssinatura(
      escritorioFolha.advogados[0]!.nome,
      escritorioFolha.advogados[0]!.oab,
    ),
  ),
  'advogado 1 formatado',
)
assert(
  plainPet.includes(
    formatarLinhaAdvogadoAssinatura(
      escritorioFolha.advogados[1]!.nome,
      escritorioFolha.advogados[1]!.oab,
    ),
  ),
  'advogado 2 formatado',
)
assert(!/Fernando Custódio/.test(plainPet), 'sem Custódio na assinatura')
assert(
  plainPet.includes('habitualidade da pesca artesanal'),
  'tese 1 sem rótulo',
)
assert(!/Tese\s*1\s*:/i.test(plainPet), 'sem prefixo Tese 1:')

const folha = gerarFolhaRostoDocx({
  dados,
  escritorio: escritorioFolha,
  extras: extrasBase,
})
assert(folha.buffer.length > 1000, `folha vazia: ${folha.avisos.join('; ')}`)
const folhaPath = path.join(outDir, nomeArquivoFolhaRosto(dados.nome))
try {
  fs.writeFileSync(folhaPath, folha.buffer)
} catch {
  const alt = path.join(outDir, `Folha_de_Rosto_Joao_Teste_${Date.now()}.docx`)
  fs.writeFileSync(alt, folha.buffer)
  console.warn('arquivo bloqueado, gravou em', alt)
}

const modeloFolha = fs.readFileSync(CAMINHO_MODELO_FOLHA_ROSTO)
const cmpFolha = compararPartesImutaveis(
  modeloFolha,
  folha.buffer,
  PARTES_IMUTAVEIS_FOLHA_DOCX,
)
assert(
  cmpFolha.ok,
  `partes imutáveis folha divergiram: ${cmpFolha.diffs.join(', ')}`,
)
const docFolha = new PizZip(folha.buffer).file('word/document.xml')!.asText()
checarDocXmlLimpo(docFolha)
const plainFolha = textoPlanoDeXml(docFolha)

// —— Conferência petição × folha ——
assert(plainFolha.includes('João Teste 5'), 'folha: nome')
assert(plainFolha.includes(dados.nascimento), 'folha: nascimento')
assert(plainFolha.includes(dados.der), 'folha: DER')
assert(
  plainPet.includes(dados.nascimento) && plainFolha.includes(dados.nascimento),
  'nascimento alinhado',
)
assert(plainPet.includes('20/11/2025') || plainPet.includes('20/11/25'), 'petição cita DER')
if (/REAP\s*2025/i.test(plainPet)) {
  assert(
    /REAP\s*2025\s*e\s*DAEs/i.test(plainFolha),
    'folha deve listar REAP 2025 e DAEs quando a petição cita REAP 2025',
  )
}
for (const a of escritorioFolha.advogados) {
  assert(plainFolha.includes(a.nome), `folha advogado ${a.nome}`)
  assert(plainFolha.includes(a.oab), `folha OAB ${a.oab}`)
}

// —— Combinações ——
type Combo = {
  nome: string
  patch: Partial<DadosSeguroDefeso>
  expect?: {
    semRecursoCols?: boolean
    territorioB?: boolean
    laboralB?: boolean
    sem63?: boolean
    semCapX?: boolean
    bloqueadoLaboral?: boolean
  }
}

const combos: Combo[] = [
  {
    nome: 'com recurso / território A / laboral A / com 6.3 / com X',
    patch: {
      houveRecurso: true,
      variante33: 'A',
      variante34: 'A',
      perfilCompreensao: true,
      temNotificacaoOrcamentaria: true,
    },
  },
  {
    nome: 'sem recurso / território B / laboral B / sem 6.3 / sem X',
    patch: {
      houveRecurso: false,
      variante33: 'B',
      variante34: 'B',
      perfilCompreensao: false,
      temNotificacaoOrcamentaria: false,
    },
    expect: {
      semRecursoCols: true,
      territorioB: true,
      laboralB: true,
      sem63: true,
      semCapX: true,
    },
  },
  {
    nome: 'laboral OUTRA → bloqueia',
    patch: { variante34: 'OUTRA' },
    expect: { bloqueadoLaboral: true },
  },
]

const comboResults: { nome: string; ok: boolean; detalhe?: string }[] = []

for (const c of combos) {
  const d = { ...fixtureSeguroDefeso({}), ...c.patch }
  const r = gerarPeticaoMatrizDocx(d, {
    conteudo: montarConteudoSeguroDefeso(
      c.expect?.bloqueadoLaboral
        ? { ...d, variante34: 'A' } // montarConteudo não precisa de OUTRA
        : d,
    ),
    provas: extrasBase.provas,
  })

  if (c.expect?.bloqueadoLaboral) {
    const ok =
      Boolean(r.bloqueado) &&
      r.avisos.some((a) => a.includes(AVISO_TESE_LABORAL))
    comboResults.push({
      nome: c.nome,
      ok,
      detalhe: ok ? undefined : r.avisos.join('; '),
    })
    continue
  }

  if (r.bloqueado || !r.buffer.length) {
    comboResults.push({
      nome: c.nome,
      ok: false,
      detalhe: r.avisos.join('; '),
    })
    continue
  }

  const xml = new PizZip(r.buffer).file('word/document.xml')!.asText()
  const plain = textoPlanoDeXml(xml)
  try {
    checarDocXmlLimpo(xml)
    assert(
      compararPartesImutaveis(modeloPet, r.buffer).ok,
      'partes imutáveis',
    )
    if (c.expect?.semRecursoCols) {
      assert(!/Decisão recursal/.test(plain), 'coluna Decisão recursal deveria sumir')
      const tl = [...xml.matchAll(/<w:tbl\b[\s\S]*?<\/w:tbl>/g)].find((m) =>
        /Início do defeso/.test(textoPlanoDeXml(m[0])),
      )
      assert(Boolean(tl), 'timeline 02')
      const labelRow = [...tl![0].matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)][1]
      assert(Boolean(labelRow), 'linha de rótulos timeline 02')
      const cells = [...labelRow![0].matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g)]
      assert(cells.length === 4, `timeline 02 deveria ter 4 cols, tem ${cells.length}`)
      const rotulos = cells.map((c) => textoPlanoDeXml(c[0])).join('|')
      assert(!/Recurso/.test(rotulos), `rótulo Recurso deveria sair: ${rotulos}`)
    }
    if (c.expect?.territorioB) {
      assert(
        plain.includes('Tal circunstância é compatível'),
        'parágrafo B território',
      )
      assert(
        !plain.includes('corroborando o vínculo territorial da parte autora com a locali'),
        'parágrafo A território deveria sair',
      )
    }
    if (c.expect?.laboralB) {
      assert(plain.includes('vínculo laboral pretérito'), 'tese B')
      assert(
        !plain.includes('A CTPS Digital não registra contratos de trabalho'),
        'tese A deveria sair',
      )
    }
    if (c.expect?.sem63) {
      assert(
        !plain.includes('Possibilidade de equívoco de compreensão'),
        '6.3 deveria sair',
      )
      assert(/6\.3\./.test(plain), 'deveria haver 6.3 renumerado (ex-6.4)')
    }
    if (c.expect?.semCapX) {
      assert(
        !/NOTIFICAÇÃO SOBRE LIMITAÇÃO DE RECURSOS/.test(plain),
        'cap X deveria sair',
      )
      assert(
        /X\s*[–—-]\s*DA PRETENSÃO/.test(plain),
        'XI deveria virar X – DA PRETENSÃO',
      )
      assert(!/XI\s*[–—-]\s*DA PRETENSÃO/.test(plain), 'XI residual')
    }
    comboResults.push({ nome: c.nome, ok: true })
  } catch (e) {
    comboResults.push({
      nome: c.nome,
      ok: false,
      detalhe: e instanceof Error ? e.message : String(e),
    })
  }
}

const report = {
  petBytes: pet.buffer.length,
  folhaBytes: folha.buffer.length,
  petPath,
  folhaPath,
  cmpPet,
  cmpFolha,
  caminhoModeloPeticao: CAMINHO_MODELO_PETICAO_MATRIZ,
  caminhoModeloFolha: CAMINHO_MODELO_FOLHA_ROSTO,
  combos: comboResults,
  ok: comboResults.every((c) => c.ok),
}

fs.writeFileSync(
  path.join(outDir, 'comparacao-estrutural.json'),
  JSON.stringify(report, null, 2),
)

console.log(JSON.stringify(report, null, 2))
if (!report.ok) {
  process.exit(1)
}
console.log('OK validar-matriz-joao')
