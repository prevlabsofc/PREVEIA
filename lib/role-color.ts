/**
 * Aparência visual do cargo no avatar (bolinha de cor).
 * Dono = offices.owner_id (não confundir com super admin da plataforma).
 */

import {
  ROTULO_SOCIO_FUNDADOR,
  rotuloPapel,
} from '@/lib/papeis/rotulos'

export const COR_CARGO_DONO = '#D9A21B'
export const COR_CARGO_SEM = '#9CA3AF'
/** @deprecated Preferir ROTULO_SOCIO_FUNDADOR — mantido como alias de exibição. */
export const NOME_CARGO_DONO = ROTULO_SOCIO_FUNDADOR
export const NOME_CARGO_SEM = 'Sem cargo'

export type AparenciaCargo = {
  cor: string
  nome: string
}

/** Cor da bolinha: dono → dourado; cargo → office_roles.cor; senão → cinza. */
export function resolverCorCargo(opts: {
  isOwner?: boolean | null
  roleCor?: string | null
}): string {
  if (opts.isOwner) return COR_CARGO_DONO
  const c = String(opts.roleCor || '').trim()
  if (c) return c
  return COR_CARGO_SEM
}

/** Nome exibido no tooltip da bolinha. */
export function resolverNomeCargo(opts: {
  isOwner?: boolean | null
  roleNome?: string | null
}): string {
  if (opts.isOwner) return NOME_CARGO_DONO
  const n = String(opts.roleNome || '').trim()
  if (n) return rotuloPapel(n)
  return NOME_CARGO_SEM
}

export function resolverAparenciaCargo(opts: {
  isOwner?: boolean | null
  roleCor?: string | null
  roleNome?: string | null
}): AparenciaCargo {
  return {
    cor: resolverCorCargo(opts),
    nome: resolverNomeCargo(opts),
  }
}

/** ~10px num avatar de 36px; mínimo 6px. */
export function tamanhoBolinhaCargo(avatarSize: number): number {
  return Math.max(6, Math.round(avatarSize * (10 / 36)))
}
