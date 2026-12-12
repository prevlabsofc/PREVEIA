/**
 * Campos automáticos LGPD para modelos do escritório.
 * Troca dados pessoais por marcadores curtos: {{nome}}, {{cpf}}, {{nb}}, {{endereco}}, datas e valores.
 */

import type { VariavelModeloPessoal } from './tipos'
import { tokenVariavelPessoal } from './tipos'

/** Preferência de chave curta (LGPD / preenchimento automático). */
const ALIASES_CURTOS: Array<{
  chave: string
  rotulo: string
  origem: VariavelModeloPessoal['origem']
  match: RegExp
}> = [
  {
    chave: 'nome',
    rotulo: 'Nome',
    origem: 'cliente',
    match: /^(cliente_)?nome(_cliente)?$|^autor$|^requerente$/i,
  },
  {
    chave: 'cpf',
    rotulo: 'CPF',
    origem: 'cliente',
    match: /^(cliente_)?cpf(_cliente)?$/i,
  },
  {
    chave: 'nb',
    rotulo: 'NB',
    origem: 'processo',
    match: /^(numero_)?beneficio$|^nb$|^n_?beneficio$/i,
  },
  {
    chave: 'endereco',
    rotulo: 'Endereço',
    origem: 'cliente',
    match: /^(cliente_)?endereco(_cliente|_completo)?$/i,
  },
  {
    chave: 'data_nascimento',
    rotulo: 'Data de nascimento',
    origem: 'cliente',
    match: /^(cliente_)?(data_)?nascimento$/i,
  },
  {
    chave: 'der',
    rotulo: 'DER',
    origem: 'processo',
    match: /^der$|^data_requerimento$/i,
  },
  {
    chave: 'valor_causa',
    rotulo: 'Valor da causa',
    origem: 'processo',
    match: /^valor(_causa|_1)?$/i,
  },
  {
    chave: 'comarca',
    rotulo: 'Comarca',
    origem: 'processo',
    match: /^comarca$|^cidade_foro$/i,
  },
  {
    chave: 'vara',
    rotulo: 'Vara / juízo',
    origem: 'processo',
    match: /^vara$|^juizo$|^tribunal$/i,
  },
]

function slug(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'campo'
}

/** Remapeia variáveis detectadas para chaves curtas estáveis (sem dados pessoais no modelo). */
export function canonizarCamposAutomaticos(
  variaveis: VariavelModeloPessoal[],
): VariavelModeloPessoal[] {
  const usados = new Set<string>()
  const out: VariavelModeloPessoal[] = []

  for (const v of variaveis) {
    if (v.variavel === false) {
      out.push(v)
      continue
    }
    const chaveOrig = slug(v.chave)
    const alias = ALIASES_CURTOS.find((a) => a.match.test(chaveOrig))
    let chave = alias?.chave || chaveOrig
    if (usados.has(chave)) {
      let n = 2
      while (usados.has(`${chave}_${n}`)) n++
      chave = `${chave}_${n}`
    }
    usados.add(chave)
    out.push({
      ...v,
      chave,
      rotulo: alias?.rotulo || v.rotulo || chave,
      origem: alias?.origem || v.origem || 'manual',
      mapa_canonico: alias
        ? alias.chave === 'nome'
          ? 'nome_cliente'
          : alias.chave === 'cpf'
            ? 'cpf_cliente'
            : alias.chave === 'endereco'
              ? 'endereco_cliente'
              : alias.chave
        : v.mapa_canonico || null,
      variavel: true,
    })
  }
  return out
}

/** Substitui literais de exemplo no texto pelos tokens {{chave}} (já canônicos). */
export function aplicarMarcadoresNoTexto(
  texto: string,
  variaveis: VariavelModeloPessoal[],
): string {
  let out = texto
  const ordenadas = [...variaveis]
    .filter((v) => v.variavel !== false && (v.valor_exemplo || '').trim().length >= 2)
    .sort((a, b) => String(b.valor_exemplo).length - String(a.valor_exemplo).length)

  for (const v of ordenadas) {
    const lit = String(v.valor_exemplo).trim()
    if (!lit) continue
    const token = tokenVariavelPessoal(v.chave)
    // Substitui todas as ocorrências literais
    out = out.split(lit).join(token)
  }
  return out
}

/** Lista mínima de campos automáticos sugeridos num modelo novo. */
export function camposAutomaticosPadrao(): VariavelModeloPessoal[] {
  return [
    { chave: 'nome', rotulo: 'Nome', origem: 'cliente', mapa_canonico: 'nome_cliente', variavel: true },
    { chave: 'cpf', rotulo: 'CPF', origem: 'cliente', mapa_canonico: 'cpf_cliente', variavel: true },
    { chave: 'nb', rotulo: 'NB', origem: 'processo', mapa_canonico: 'nb', variavel: true },
    {
      chave: 'endereco',
      rotulo: 'Endereço',
      origem: 'cliente',
      mapa_canonico: 'endereco_cliente',
      variavel: true,
    },
    {
      chave: 'data_nascimento',
      rotulo: 'Data de nascimento',
      origem: 'cliente',
      mapa_canonico: 'data_nascimento',
      variavel: true,
    },
    {
      chave: 'der',
      rotulo: 'DER',
      origem: 'processo',
      mapa_canonico: 'der',
      variavel: true,
    },
    {
      chave: 'valor_causa',
      rotulo: 'Valor da causa',
      origem: 'processo',
      mapa_canonico: 'valor_causa',
      variavel: true,
    },
    {
      chave: 'comarca',
      rotulo: 'Comarca',
      origem: 'processo',
      mapa_canonico: 'comarca',
      variavel: true,
    },
    { chave: 'vara', rotulo: 'Vara / juízo', origem: 'processo', mapa_canonico: 'vara', variavel: true },
  ]
}
