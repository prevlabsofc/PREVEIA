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
    codigo === 'PLAN_LIMIT_REACHED' ||
    codigo === 'CHAT_LIMIT_REACHED' ||
    codigo === 'cota_esgotada' ||
    codigo === 'trial_expirado' ||
    codigo === 'trial_expired' ||
    // Anti-abuso do trial — NÃO abrem o pop-up de plano (só mensagem).
    codigo === 'email_nao_confirmado' ||
    codigo === 'email_descartavel' ||
    codigo === 'trial_ip_limite'
  )
}

/** Só cotas/limites de plano — abre LimitePlanoModal. */
export function ehErroPopUpPlano(codigo: string | null | undefined): boolean {
  return (
    codigo === 'PLAN_LIMIT_REACHED' ||
    codigo === 'CHAT_LIMIT_REACHED' ||
    codigo === 'cota_esgotada' ||
    codigo === 'trial_expirado' ||
    codigo === 'trial_expired' ||
    codigo === 'limite_usuarios_plano' ||
    codigo === 'equipe_plano_indisponivel' ||
    codigo === 'espaco_cheio' ||
    codigo === 'cota_pdf' ||
    codigo === 'cota_imagem' ||
    codigo === 'memoria_cheia' ||
    codigo === 'importacao_plano'
  )
}
