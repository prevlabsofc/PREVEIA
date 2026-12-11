/**
 * Helpers de classificação de erro de cota — seguros para client components.
 */

export function ehErroTecnicoCota(codigo: string | null | undefined): boolean {
  return (
    codigo === 'cota_indisponivel' ||
    codigo === 'config_ausente' ||
    codigo === 'consumo_indisponivel'
  )
}

export function ehErroLimiteCota(codigo: string | null | undefined): boolean {
  return (
    codigo === 'cota_esgotada' ||
    codigo === 'trial_expirado' ||
    codigo === 'trial_expired' ||
    codigo === 'email_nao_confirmado' ||
    codigo === 'email_descartavel' ||
    codigo === 'trial_ip_limite'
  )
}
