import type { CategoriaDocSensivel } from '@/lib/lgpd/constantes'

/**
 * Classifica título/nome/tipo de documento como sensível (laudo, perícia, CNIS).
 * Usado no log de acesso — heurística conservadora (melhor registrar a mais).
 */
export function categorizarDocumentoSensivel(opts: {
  titulo?: string | null
  agentType?: string | null
  nomeArquivo?: string | null
  mime?: string | null
}): CategoriaDocSensivel | null {
  const blob = [opts.titulo, opts.agentType, opts.nomeArquivo]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  if (!blob.trim()) return null

  if (/\bcnis\b|cadastro nacional de informacoes sociais/.test(blob)) {
    return 'cnis'
  }
  if (/pericia|pericial|laudo pericial|medico perito/.test(blob)) {
    return 'pericia'
  }
  if (/laudo|exame medico|atestado medico|cid[-\s]?\d|incapacidade/.test(blob)) {
    return 'laudo'
  }
  // Dados de saúde / INSS frequentemente sensíveis
  if (
    /dados de saude|prontuario|receita medica|historico clinico|beneficio por incapacidade/.test(
      blob,
    )
  ) {
    return 'sensivel'
  }

  return null
}

export function documentoEhSensivel(opts: {
  titulo?: string | null
  agentType?: string | null
  nomeArquivo?: string | null
}): boolean {
  return categorizarDocumentoSensivel(opts) !== null
}
