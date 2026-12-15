/**
 * Capitais das Seções Judiciárias do TRF1 (endereçamento JEF na sede da seção).
 */

export type SecaoCapitalTrf1 = {
  capital: string
  /** Ex.: SEÇÃO JUDICIÁRIA DO AMAZONAS */
  rotuloSecao: string
}

export const SECAO_JUDICIARIA_CAPITAL_TRF1: Record<string, SecaoCapitalTrf1> = {
  AC: { capital: 'Rio Branco', rotuloSecao: 'SEÇÃO JUDICIÁRIA DO ACRE' },
  AM: { capital: 'Manaus', rotuloSecao: 'SEÇÃO JUDICIÁRIA DO AMAZONAS' },
  AP: { capital: 'Macapá', rotuloSecao: 'SEÇÃO JUDICIÁRIA DO AMAPÁ' },
  BA: { capital: 'Salvador', rotuloSecao: 'SEÇÃO JUDICIÁRIA DA BAHIA' },
  DF: { capital: 'Brasília', rotuloSecao: 'SEÇÃO JUDICIÁRIA DO DISTRITO FEDERAL' },
  GO: { capital: 'Goiânia', rotuloSecao: 'SEÇÃO JUDICIÁRIA DE GOIÁS' },
  MA: { capital: 'São Luís', rotuloSecao: 'SEÇÃO JUDICIÁRIA DO MARANHÃO' },
  MT: { capital: 'Cuiabá', rotuloSecao: 'SEÇÃO JUDICIÁRIA DE MATO GROSSO' },
  PA: { capital: 'Belém', rotuloSecao: 'SEÇÃO JUDICIÁRIA DO PARÁ' },
  PI: { capital: 'Teresina', rotuloSecao: 'SEÇÃO JUDICIÁRIA DO PIAUÍ' },
  RO: { capital: 'Porto Velho', rotuloSecao: 'SEÇÃO JUDICIÁRIA DE RONDÔNIA' },
  RR: { capital: 'Boa Vista', rotuloSecao: 'SEÇÃO JUDICIÁRIA DE RORAIMA' },
  TO: { capital: 'Palmas', rotuloSecao: 'SEÇÃO JUDICIÁRIA DO TOCANTINS' },
}

export function juizoSecaoCapitalTexto(uf: string): string | null {
  const ufKey = String(uf || '').trim().toUpperCase()
  const cap = SECAO_JUDICIARIA_CAPITAL_TRF1[ufKey]
  if (!cap) return null
  const cidade = cap.capital.toLocaleUpperCase('pt-BR')
  return `AO JUÍZO DO JUIZADO ESPECIAL FEDERAL CÍVEL DE ${cidade} – ${cap.rotuloSecao}`
}

export function juizoSubsecaoTexto(
  cidadeSede: string,
  uf: string,
  opts?: { adjunto?: boolean },
): string {
  const cidade = String(cidadeSede || '').trim().toLocaleUpperCase('pt-BR')
  const ufKey = String(uf || '').trim().toUpperCase()
  const adj = opts?.adjunto ? ' ADJUNTO' : ''
  return `AO JUÍZO DO JUIZADO ESPECIAL FEDERAL CÍVEL${adj} DA SUBSEÇÃO JUDICIÁRIA DE ${cidade}/${ufKey}`
}