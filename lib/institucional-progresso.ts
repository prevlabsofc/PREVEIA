/**
 * Progresso das etapas da página Institucional.
 * Banner global usa os 5 obrigatórios Marple em `calcularProgressoCadastro`.
 * Aqui cada etapa tem seu próprio recorte.
 */

import type { CampoCadastroPendente, ProgressoCadastro } from '@/lib/cadastro-progresso'

export type InstitucionalTabId = 'escritorio' | 'advogado' | 'equipe' | 'cargos'

export type EscritorioProgressoInput = {
  nome?: string | null
  cep?: string | null
  logradouro?: string | null
  cidade?: string | null
  uf?: string | null
  email_intimacao?: string | null
  /** Quando true, nome do escritório é dispensado. */
  atuo_sem_sociedade?: boolean | null
}

export type EtapaProgresso = {
  id: InstitucionalTabId
  completo: boolean
  faltando: number
  pendentes: CampoCadastroPendente[]
}

function str(v: unknown): string {
  return String(v ?? '').trim()
}

/** Campos essenciais do escritório (timbre / petições). */
export function calcularProgressoEscritorio(form: EscritorioProgressoInput): ProgressoCadastro {
  const cep = str(form.cep).replace(/\D/g, '')
  const semSociedade = form.atuo_sem_sociedade === true
  const checks: Array<{ ok: boolean; pendente: CampoCadastroPendente }> = [
    {
      ok: semSociedade || Boolean(str(form.nome)),
      pendente: { id: 'nome', label: 'Nome do escritório', href: '/institucional?tab=escritorio' },
    },
    {
      ok: cep.length === 8 && Boolean(str(form.logradouro) && str(form.cidade) && str(form.uf)),
      pendente: { id: 'endereco', label: 'Endereço', href: '/institucional?tab=escritorio' },
    },
    {
      ok: Boolean(str(form.email_intimacao)),
      pendente: {
        id: 'email_intimacao',
        label: 'E-mail de intimação',
        href: '/institucional?tab=escritorio',
      },
    },
  ]

  const pendentes = checks.filter((c) => !c.ok).map((c) => c.pendente)
  const feitos = checks.length - pendentes.length
  return {
    percent: Math.round((feitos / checks.length) * 100),
    pendentes,
    completo: pendentes.length === 0,
  }
}

/** Recorte da etapa Advogado: nome + OAB (campos de Meus dados / Profissional). */
export function calcularProgressoAdvogadoEtapa(
  lawyer: Record<string, unknown> | null | undefined,
): ProgressoCadastro {
  const nome = str(lawyer?.name)
  const oabNum = str(lawyer?.oab_number)
  const oabUf = str(lawyer?.oab_uf)
  const checks: Array<{ ok: boolean; pendente: CampoCadastroPendente }> = [
    {
      ok: Boolean(nome),
      pendente: {
        id: 'nome_advogado',
        label: 'Nome completo',
        href: '/institucional?tab=advogado',
      },
    },
    {
      ok: Boolean(oabNum && oabUf),
      pendente: {
        id: 'oab',
        label: 'OAB + UF',
        href: '/institucional?tab=advogado',
      },
    },
  ]
  const pendentes = checks.filter((c) => !c.ok).map((c) => c.pendente)
  const feitos = checks.length - pendentes.length
  return {
    percent: Math.round((feitos / checks.length) * 100),
    pendentes,
    completo: pendentes.length === 0,
  }
}

export function calcularProgressoEquipe(opts: {
  memberCount: number
  inviteCount: number
}): ProgressoCadastro {
  const temEquipe = opts.memberCount > 1 || opts.inviteCount > 0
  const pendentes: CampoCadastroPendente[] = temEquipe
    ? []
    : [{ id: 'convite', label: 'Convidar membro', href: '/institucional?tab=equipe' }]
  return {
    percent: temEquipe ? 100 : 0,
    pendentes,
    completo: temEquipe,
  }
}

export function calcularProgressoCargos(roleCount: number): ProgressoCadastro {
  const ok = roleCount > 0
  const pendentes: CampoCadastroPendente[] = ok
    ? []
    : [{ id: 'cargos', label: 'Cargos', href: '/institucional?tab=cargos' }]
  return {
    percent: ok ? 100 : 0,
    pendentes,
    completo: ok,
  }
}

export function progressoEtapa(
  id: InstitucionalTabId,
  ctx: {
    form: EscritorioProgressoInput
    lawyer: Record<string, unknown> | null
    memberCount: number
    inviteCount: number
    roleCount: number
  },
): EtapaProgresso {
  let p: ProgressoCadastro
  switch (id) {
    case 'escritorio':
      p = calcularProgressoEscritorio(ctx.form)
      break
    case 'advogado':
      p = calcularProgressoAdvogadoEtapa(ctx.lawyer)
      break
    case 'equipe':
      p = calcularProgressoEquipe({
        memberCount: ctx.memberCount,
        inviteCount: ctx.inviteCount,
      })
      break
    case 'cargos':
      p = calcularProgressoCargos(ctx.roleCount)
      break
  }
  return {
    id,
    completo: p.completo,
    faltando: p.pendentes.length,
    pendentes: p.pendentes,
  }
}

export function contarEtapasCompletas(etapas: EtapaProgresso[]): {
  feitas: number
  total: number
} {
  return {
    feitas: etapas.filter((e) => e.completo).length,
    total: etapas.length,
  }
}
