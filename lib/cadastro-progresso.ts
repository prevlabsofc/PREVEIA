/**
 * Progresso do perfil do advogado para o banner "Complete seu cadastro".
 * Selfie é opcional e não entra no percentual.
 */

export type CampoCadastroPendente = {
  id: string
  label: string
  href: string
}

export type ProgressoCadastro = {
  percent: number
  pendentes: CampoCadastroPendente[]
  completo: boolean
}

type LawyerLike = Record<string, unknown> | null | undefined

function str(v: unknown): string {
  return String(v ?? '').trim()
}

function temCpf(lawyer: LawyerLike): boolean {
  const n = str(lawyer?.cpf).replace(/\D/g, '')
  return n.length === 11
}

function temWhatsapp(lawyer: LawyerLike): boolean {
  const n = str(lawyer?.whatsapp || lawyer?.phone).replace(/\D/g, '')
  return n.length >= 10
}

function temCidadeUf(lawyer: LawyerLike): boolean {
  return Boolean(str(lawyer?.cidade) && str(lawyer?.estado || lawyer?.oab_uf))
}

function temEndereco(lawyer: LawyerLike): boolean {
  // "Mesmo do escritório": exige ao menos cidade/UF do perfil (local do escritório)
  if (lawyer?.endereco_mesmo_escritorio === true) {
    return Boolean(str(lawyer?.cidade) && str(lawyer?.estado || lawyer?.oab_uf))
  }
  // Flag explicitamente false ou ainda não definida com dados pessoais
  const cep = str(lawyer?.endereco_cep || lawyer?.cep).replace(/\D/g, '')
  const rua = str(lawyer?.endereco_logradouro || lawyer?.endereco)
  const cidade = str(lawyer?.endereco_cidade || lawyer?.cidade)
  const uf = str(lawyer?.endereco_uf || lawyer?.estado)
  return cep.length === 8 && Boolean(rua && cidade && uf)
}

function temAssinatura(lawyer: LawyerLike): boolean {
  return Boolean(str(lawyer?.signature_url))
}

/** Campos obrigatórios do perfil completo (sem selfie). */
export function calcularProgressoCadastro(lawyer: LawyerLike): ProgressoCadastro {
  const checks: Array<{ ok: boolean; pendente: CampoCadastroPendente }> = [
    {
      ok: Boolean(str(lawyer?.name)),
      pendente: {
        id: 'name',
        label: 'Nome',
        href: '/configuracoes?tab=pessoal&campo=name',
      },
    },
    {
      ok: Boolean(str(lawyer?.email)),
      pendente: {
        id: 'email',
        label: 'Email',
        href: '/configuracoes?tab=pessoal&campo=email',
      },
    },
    {
      ok: temWhatsapp(lawyer),
      pendente: {
        id: 'whatsapp',
        label: 'WhatsApp',
        href: '/configuracoes?tab=pessoal&campo=whatsapp',
      },
    },
    {
      ok: temCidadeUf(lawyer),
      pendente: {
        id: 'cidade',
        label: 'Cidade e Estado',
        href: '/configuracoes?tab=pessoal&campo=cidade',
      },
    },
    {
      ok: temCpf(lawyer),
      pendente: {
        id: 'cpf',
        label: 'CPF',
        href: '/configuracoes?tab=pessoal&campo=cpf',
      },
    },
    {
      ok: temEndereco(lawyer),
      pendente: {
        id: 'endereco',
        label: 'Endereço',
        href: '/configuracoes?tab=pessoal&campo=endereco',
      },
    },
    {
      ok: temAssinatura(lawyer),
      pendente: {
        id: 'assinatura',
        label: 'Assinatura',
        href: '/configuracoes?tab=pessoal&campo=assinatura',
      },
    },
  ]

  const pendentes = checks.filter((c) => !c.ok).map((c) => c.pendente)
  const feitos = checks.length - pendentes.length
  const percent = Math.round((feitos / checks.length) * 100)

  return {
    percent,
    pendentes,
    completo: pendentes.length === 0,
  }
}
