/**
 * Progresso do perfil do advogado para o banner "Complete seu cadastro" (Marple).
 * Obrigatórios para petição: nome, CPF, OAB, nome do escritório (ou autônomo).
 * Logo e endereço NÃO bloqueiam. Selfie, honorários, TRF/região/vara padrão NÃO entram
 * (competência da petição vem do endereço do cliente).
 */

import {
  avaliarCamposPeticao,
  montarFormPrerequisitos,
  prerequisitosCompletos,
  type PeticaoPrerequisitosForm,
} from '@/lib/peticao-prerequisitos'
import type { LawyerOab } from '@/lib/lawyer-oabs'
import type { Office } from '@/lib/escritorio'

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
type OfficeLike = Partial<Office> | null | undefined

export type DadosProgressoCadastro = {
  lawyer?: LawyerLike
  office?: OfficeLike
  oabs?: Array<{ numero?: string | null; uf?: string | null; is_principal?: boolean; tipo?: string }> | null
}

const HREF_POR_CAMPO: Record<string, string> = {
  nome_advogado: '/institucional?tab=advogado&campo=name',
  cpf: '/institucional?tab=advogado&campo=cpf',
  oab: '/institucional?tab=advogado&campo=oab',
  endereco: '/institucional?tab=escritorio&campo=cep',
  email_intimacao: '/institucional?tab=escritorio&campo=email_intimacao',
  nome_escritorio: '/institucional?tab=escritorio&campo=nome',
}

function isLegacyLawyerOnly(
  input: DadosProgressoCadastro | LawyerLike,
): input is LawyerLike {
  if (!input || typeof input !== 'object') return true
  return !('lawyer' in input || 'office' in input || 'oabs' in input)
}

function formFromInput(input: DadosProgressoCadastro | LawyerLike): PeticaoPrerequisitosForm {
  if (isLegacyLawyerOnly(input)) {
    const lawyer = (input || {}) as Record<string, unknown>
    return montarFormPrerequisitos({
      lawyer,
      office: null,
      oabs: [],
    })
  }
  const dados = input as DadosProgressoCadastro
  const lawyer = (dados.lawyer || {}) as Record<string, unknown>
  const oabs = (dados.oabs || []) as LawyerOab[]
  return montarFormPrerequisitos({
    lawyer,
    office: dados.office || null,
    oabs,
  })
}

/** Campos obrigatórios Marple para banner / completude (sem logo nem endereço). */
export function calcularProgressoCadastro(
  input: DadosProgressoCadastro | LawyerLike,
): ProgressoCadastro {
  const form = formFromInput(input)
  const campos = avaliarCamposPeticao(form)
  const obrigatorios = campos.filter((c) => c.obrigatorio && !c.dispensado)
  const autonomo = form.atuo_sem_sociedade === true
  const pendentes: CampoCadastroPendente[] = obrigatorios
    .filter((c) => !c.preenchido)
    .map((c) => {
      let href = HREF_POR_CAMPO[c.id] || '/institucional'
      // Autônomo: nome do escritório dispensado; demais dados no advogado
      if (autonomo && c.id === 'nome_escritorio') {
        href = '/institucional?tab=advogado'
      }
      return { id: c.id, label: c.label, href }
    })

  const feitos = obrigatorios.length - pendentes.length
  const percent =
    obrigatorios.length === 0
      ? 100
      : Math.round((feitos / obrigatorios.length) * 100)

  return {
    percent,
    pendentes,
    completo: prerequisitosCompletos(campos),
  }
}
