/**
 * Checagem automática pós-geração ("pronta de primeira").
 * Corrige o mecânico; o restante vira [COMPLETAR] ou aviso no relatório.
 */

import { marcadorCompletar, listarCamposCompletar } from '@/lib/peticao/completar'

export type AvisoPronta = {
  codigo: string
  mensagem: string
  corrigido?: boolean
}

export type ResultadoProntaDePrimeira = {
  texto: string
  avisos: AvisoPronta[]
  camposCompletar: number
}

const MARCAS_INTERNAS = [
  /\bSD\s*P\s*I\s*\d+\b/gi,
  /\{\{/g,
  /\[\[/g,
]

/**
 * Corrige problemas mecânicos e sinaliza o restante.
 */
export function checarProntaDePrimeira(
  textoBruto: string,
  opts?: {
    nomeEsperado?: string
    cpfEsperado?: string
    valorCausaEsperado?: string
  },
): ResultadoProntaDePrimeira {
  const avisos: AvisoPronta[] = []
  let texto = String(textoBruto || '')

  // 1) Remover marcas internas óbvias
  for (const re of MARCAS_INTERNAS) {
    re.lastIndex = 0
    if (re.test(texto)) {
      re.lastIndex = 0
      avisos.push({
        codigo: 'marca_interna',
        mensagem: 'Removida marca interna residual',
        corrigido: true,
      })
      texto = texto.replace(re, '')
    }
  }

  // 1b) Ortografia mecânica — só em texto livre (não em JSON estruturado SD)
  const ehJsonEstruturado = /<<<\s*SEGURO_DEFESO/i.test(texto) && texto.includes('{')
  if (!ehJsonEstruturado) {
    const ORTO: Array<[RegExp, string, string]> = [
      [/\bnao\b/g, 'não', 'acentuação: nao→não'],
      [/\bvoce\b/g, 'você', 'acentuação: voce→você'],
      [/\btambem\b/g, 'também', 'acentuação: tambem→também'],
      [/\bnecessario\b/g, 'necessário', 'acentuação: necessario→necessário'],
      [/\bjah\b/gi, 'já', 'ortografia: jah→já'],
    ]
    for (const [re, sub, msg] of ORTO) {
      re.lastIndex = 0
      if (re.test(texto)) {
        re.lastIndex = 0
        texto = texto.replace(re, sub)
        avisos.push({ codigo: 'ortografia', mensagem: msg, corrigido: true })
      }
    }
  }

  // 2) Capítulos numerados em sequência (I–VI no texto visível)
  const caps = [
    ...texto.matchAll(
      /\b([IVX]+)\s*[–—-]\s*(PRELIMINARMENTE|SÍNTESE|FATOS|FUNDAMENTAÇÃO|DIREITO|PROVAS|PEDIDO)/gi,
    ),
  ]
  if (caps.length >= 2) {
    const romanos = caps.map((m) => String(m[1]).toUpperCase())
    const esperado = ['I', 'II', 'III', 'IV', 'V', 'VI']
    let ok = true
    for (let i = 0; i < romanos.length; i++) {
      if (romanos[i] !== esperado[i]) {
        ok = false
        break
      }
    }
    if (!ok) {
      avisos.push({
        codigo: 'capitulos_fora_ordem',
        mensagem: `Capítulos fora de sequência: ${romanos.join(', ')}`,
      })
    }
  }

  // 3) Frases cortadas (heurística: linha longa sem pontuação final)
  const linhas = texto.split(/\n+/).map((l) => l.trim()).filter(Boolean)
  for (const l of linhas) {
    if (
      l.length > 80 &&
      !/^</.test(l) &&
      !/\|/.test(l) &&
      !/[.!?…:;"')\]]$/.test(l) &&
      !/^(i{1,3}|iv|v|vi{0,3}|ix|x)\./i.test(l)
    ) {
      avisos.push({
        codigo: 'frase_cortada',
        mensagem: `Possível frase cortada: «${l.slice(0, 60)}…»`,
      })
      break
    }
  }

  // 4) Nome / CPF consistentes (se informados)
  const nome = String(opts?.nomeEsperado || '').trim()
  if (nome && texto.includes(nome)) {
    // ok
  } else if (nome) {
    avisos.push({
      codigo: 'nome_ausente',
      mensagem: 'Nome informado não aparece no corpo da peça',
    })
  }

  const cpf = String(opts?.cpfEsperado || '').trim()
  if (cpf) {
    const digits = cpf.replace(/\D/g, '')
    const ocorrencias = texto.match(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g) || []
    for (const o of ocorrencias) {
      if (o.replace(/\D/g, '') !== digits && o.replace(/\D/g, '').length === 11) {
        avisos.push({
          codigo: 'cpf_divergente',
          mensagem: 'CPF divergente encontrado no documento',
        })
        break
      }
    }
  }

  // 5) undefined/null residuais → COMPLETAR genérico
  if (/\bundefined\b|\bnull\b/i.test(texto)) {
    texto = texto.replace(/\bundefined\b/gi, marcadorCompletar('dado'))
    texto = texto.replace(/\bnull\b/gi, marcadorCompletar('dado'))
    avisos.push({
      codigo: 'null_undefined',
      mensagem: 'Substituído undefined/null por caixa COMPLETAR',
      corrigido: true,
    })
  }

  // 6) Vazamento de placeholders de desenvolvedor (caminho de arquivo, TODO, etc.)
  const VAZAMENTO_DEV =
    /\[[^\]]*(?:preencher em\s+lib\/|\.ts|TODO|FIXME)[^\]]*\]|\blib\/[\w./-]+\.ts\b/gi
  if (VAZAMENTO_DEV.test(texto)) {
    VAZAMENTO_DEV.lastIndex = 0
    texto = texto.replace(VAZAMENTO_DEV, (full) => {
      const dentro = full.replace(/^\[|\]$/g, '').trim()
      const rotulo = /CNPJ/i.test(dentro)
        ? 'CNPJ do INSS'
        : /endereço|sede/i.test(dentro)
          ? 'endereço da sede do INSS'
          : 'dado a completar'
      return marcadorCompletar(rotulo)
    })
    avisos.push({
      codigo: 'placeholder_dev',
      mensagem: 'Substituído placeholder de desenvolvedor por caixa COMPLETAR',
      corrigido: true,
    })
  }

  const camposCompletar = listarCamposCompletar(texto).length
  return { texto, avisos, camposCompletar }
}
