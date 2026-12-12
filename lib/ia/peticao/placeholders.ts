/**
 * Dados do cliente NUNCA são digitados pela IA.
 * A IA usa placeholders; o sistema preenche depois.
 */

export const PLACEHOLDERS_CLIENTE = [
  'nome',
  'cpf',
  'nb',
  'endereco',
  'der',
  'dib',
  'rg',
  'data_nascimento',
  'estado_civil',
  'profissao',
  'nacionalidade',
  'valor_causa',
] as const

export type PlaceholderCliente = (typeof PLACEHOLDERS_CLIENTE)[number]

export function marcador(chave: PlaceholderCliente | string): string {
  return `{{${chave}}}`
}

export type MapaPlaceholders = Record<string, string>

export function mapaPlaceholdersDeForm(
  form: Record<string, unknown>,
  clientName?: string,
): MapaPlaceholders {
  const ler = (...keys: string[]) => {
    for (const k of keys) {
      const v = form[k]
      if (v != null && String(v).trim()) return String(v).trim()
    }
    return ''
  }

  return {
    nome: ler('nome', 'nome_autor') || String(clientName || '').trim() || marcador('nome'),
    cpf: ler('cpf') || marcador('cpf'),
    nb: ler('nb', 'numero_beneficio', 'beneficio_nb') || marcador('nb'),
    endereco:
      ler('endereco', 'endereco_autor') ||
      [ler('rua', 'logradouro'), ler('numero'), ler('bairro'), ler('cidade', 'city'), ler('uf', 'state')]
        .filter(Boolean)
        .join(', ') ||
      marcador('endereco'),
    der: ler('der', 'data_entrada_requerimento') || marcador('der'),
    dib: ler('dib', 'data_inicio_beneficio') || marcador('dib'),
    rg: ler('rg') || marcador('rg'),
    data_nascimento:
      ler('data_nascimento', 'birth_date') || marcador('data_nascimento'),
    estado_civil: ler('estado_civil') || marcador('estado_civil'),
    profissao: ler('profissao', 'profession') || marcador('profissao'),
    nacionalidade: ler('nacionalidade') || 'brasileiro(a)',
    valor_causa: ler('valor_causa', 'valor_da_causa') || marcador('valor_causa'),
  }
}

/** Substitui {{chave}} pelos valores do mapa. */
export function preencherPlaceholders(
  texto: string,
  mapa: MapaPlaceholders,
): string {
  return texto.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (full, key: string) => {
    const k = key.toLowerCase()
    if (k in mapa && mapa[k] != null && String(mapa[k]).trim()) {
      return String(mapa[k])
    }
    return full
  })
}

/** Detecta se a IA digitou CPF/nome literal em vez de placeholder (heurística). */
export function textoTemDadoSensivelDigitado(
  texto: string,
  mapa: MapaPlaceholders,
): string[] {
  const problemas: string[] = []
  const cpf = mapa.cpf?.replace(/\D/g, '')
  if (cpf && cpf.length >= 11 && !mapa.cpf.startsWith('{{')) {
    const cpfFmt = mapa.cpf
    if (
      texto.includes(cpfFmt) &&
      !texto.includes(marcador('cpf'))
    ) {
      // OK se veio do preenchimento do sistema; na etapa pré-preenchimento é problema
    }
  }
  // Na redação bruta da IA, CPF no formato ###.###.###-## sem {{cpf}} é suspeito
  if (/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/.test(texto) && !/\{\{\s*cpf\s*\}\}/i.test(texto)) {
    problemas.push('CPF literal na redação da IA — use {{cpf}}')
  }
  return problemas
}
