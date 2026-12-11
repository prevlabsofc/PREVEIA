/**
 * Helpers de classificação de erro de cota — seguros para client components.
 */

export function ehErroTecnicoCota(codigo: string | null | undefined): boolean {
  return (
    codigo === 'cota_indisponivel' ||
    codigo === 'config_ausente' ||
    codigo === 'consumo_indisponivel' ||
    codigo === 'perfil_indisponivel'
  )
}

/** Mensagem amigável + CTA — nunca expor "Perfil do advogado não encontrado". */
export function mensagemErroPerfilAmigavel(): string {
  return (
    'Não foi possível processar sua mensagem agora. Complete seu perfil e tente novamente.\n\n' +
    '[Completar perfil](/configuracoes?tab=pessoal)'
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
