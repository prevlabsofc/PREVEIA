/**
 * Pré-requisitos Marple para gerar petição.
 * Obrigatórios: nome, CPF, OAB, nome do escritório (ou autônomo).
 * Opcionais: endereço, e-mail, logo, selfie, telefone, CNPJ/OAB sociedade.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { LawyerOab } from '@/lib/lawyer-oabs'
import type { Office } from '@/lib/escritorio'
import { cnpjSomenteDigitos, isTipoAutonomo } from '@/lib/escritorio'
import { avaliarFazParteDeEquipe } from '@/lib/equipe'
import { mascaraCEP } from '@/lib/formatar-endereco'
import { mascaraCPF, validarCpf } from '@/lib/validar-form-peticao'

export type CampoPeticaoId =
  | 'nome_advogado'
  | 'cpf'
  | 'oab'
  | 'endereco'
  | 'email_intimacao'
  | 'nome_escritorio'
  | 'selfie'
  | 'logo'
  | 'telefone'
  | 'cnpj_oab_sociedade'

export type CampoPeticaoMeta = {
  id: CampoPeticaoId
  label: string
  onde: string
  obrigatorio: boolean
  /** Quando true, o campo obrigatório é dispensado (ex.: autônomo). */
  dispensado?: boolean
  preenchido: boolean
}

export type EnderecoForm = {
  cep: string
  logradouro: string
  numero: string
  complemento: string
  bairro: string
  cidade: string
  uf: string
}

export type PeticaoPrerequisitosForm = {
  nome_advogado: string
  cpf: string
  oab_numero: string
  oab_uf: string
  /** true = usa endereço próprio (diferente do escritório). */
  endereco_diferente: boolean
  endereco: EnderecoForm
  email_intimacao: string
  nome_escritorio: string
  atuo_sem_sociedade: boolean
  /** Foto de perfil do advogado (selfie), distinta do logo. */
  selfie_url: string
  /** Logo do advogado (lawyers.logo_url); opcional na petição. */
  logo_url: string
  telefone: string
  cnpj: string
  oab_sociedade: string
}

export type PeticaoPrerequisitosEstado = {
  completo: boolean
  campos: CampoPeticaoMeta[]
  form: PeticaoPrerequisitosForm
  lawyerId: string
  officeId: string | null
  oabPrincipalId: string | null
  /** Membro de equipe real — esconde opção autônomo e trava nome do escritório. */
  fazParteDeEquipe: boolean
  officeNomeEquipe: string | null
}

function str(v: unknown): string {
  return String(v ?? '').trim()
}

function temEnderecoCompleto(e: Partial<EnderecoForm> | null | undefined): boolean {
  if (!e) return false
  const cep = str(e.cep).replace(/\D/g, '')
  return (
    cep.length === 8 &&
    Boolean(str(e.logradouro) && str(e.cidade) && str(e.uf))
  )
}

function enderecoDeOffice(office: Partial<Office> | null | undefined): EnderecoForm {
  return {
    cep: office?.cep ? mascaraCEP(String(office.cep)) : '',
    logradouro: str(office?.logradouro),
    numero: str(office?.numero),
    complemento: str(office?.complemento),
    bairro: str(office?.bairro),
    cidade: str(office?.cidade),
    uf: str(office?.uf).toUpperCase(),
  }
}

function enderecoDeLawyer(lawyer: Record<string, unknown> | null | undefined): EnderecoForm {
  return {
    cep: lawyer?.endereco_cep
      ? mascaraCEP(String(lawyer.endereco_cep))
      : lawyer?.cep
        ? mascaraCEP(String(lawyer.cep))
        : '',
    logradouro: str(lawyer?.endereco_logradouro || lawyer?.endereco),
    numero: str(lawyer?.endereco_numero),
    complemento: str(lawyer?.endereco_complemento),
    bairro: str(lawyer?.endereco_bairro),
    cidade: str(lawyer?.endereco_cidade || lawyer?.cidade),
    uf: str(lawyer?.endereco_uf || lawyer?.estado).toUpperCase(),
  }
}

export function avaliarCamposPeticao(form: PeticaoPrerequisitosForm): CampoPeticaoMeta[] {
  const temNome = Boolean(str(form.nome_advogado))
  const temCpf = validarCpf(form.cpf, { obrigatorio: true }) === null
  const temOab = Boolean(str(form.oab_numero) && str(form.oab_uf))
  const temEnd = temEnderecoCompleto(form.endereco)
  const temEmail = Boolean(str(form.email_intimacao))
  const semSociedade = form.atuo_sem_sociedade === true
  const temEscritorio = semSociedade || Boolean(str(form.nome_escritorio))
  const temSelfie = Boolean(str(form.selfie_url))
  const temLogo = Boolean(str(form.logo_url))
  const telDigits = str(form.telefone).replace(/\D/g, '')
  const temTel = telDigits.length >= 10
  const temCnpjOab =
    cnpjSomenteDigitos(form.cnpj).length === 14 || Boolean(str(form.oab_sociedade))

  return [
    {
      id: 'nome_advogado',
      label: 'Nome completo do advogado',
      onde: 'Na qualificação e na assinatura ao final da petição',
      obrigatorio: true,
      preenchido: temNome,
    },
    {
      id: 'cpf',
      label: 'CPF',
      onde: 'No cadastro profissional do advogado',
      obrigatorio: true,
      preenchido: temCpf,
    },
    {
      id: 'oab',
      label: 'Nº da OAB + UF do advogado',
      onde: 'Na qualificação e na assinatura',
      obrigatorio: true,
      preenchido: temOab,
    },
    {
      id: 'endereco',
      label: 'Endereço profissional',
      onde: "Na qualificação: 'com endereço profissional em…' (se preenchido)",
      obrigatorio: false,
      preenchido: temEnd,
    },
    {
      id: 'email_intimacao',
      label: 'E-mail para intimações',
      onde: 'Na qualificação, para receber intimações',
      obrigatorio: false,
      preenchido: temEmail,
    },
    {
      id: 'nome_escritorio',
      label: 'Nome do escritório/sociedade',
      onde: 'No cabeçalho e na qualificação',
      obrigatorio: true,
      dispensado: semSociedade,
      preenchido: temEscritorio,
    },
    {
      id: 'selfie',
      label: 'Foto de perfil (selfie)',
      onde: 'Avatar, chat, equipe e perfil público',
      obrigatorio: false,
      preenchido: temSelfie,
    },
    {
      id: 'logo',
      label: 'Logo',
      onde: 'Opcional. Aparece no topo das suas petições.',
      obrigatorio: false,
      preenchido: temLogo,
    },
    {
      id: 'telefone',
      label: 'Telefone/WhatsApp',
      onde: 'No rodapé',
      obrigatorio: false,
      preenchido: temTel,
    },
    {
      id: 'cnpj_oab_sociedade',
      label: 'CNPJ e OAB da sociedade',
      onde: 'No cabeçalho, se quiser exibir',
      obrigatorio: false,
      preenchido: temCnpjOab,
    },
  ]
}

export function prerequisitosCompletos(campos: CampoPeticaoMeta[]): boolean {
  return campos
    .filter((c) => c.obrigatorio && !c.dispensado)
    .every((c) => c.preenchido)
}

/** Monta form a partir de lawyer + office + oabs já carregados. */
export function montarFormPrerequisitos(opts: {
  lawyer: Record<string, unknown>
  office: Partial<Office> | null
  oabs: LawyerOab[]
}): PeticaoPrerequisitosForm {
  const { lawyer, office, oabs } = opts
  const principal =
    oabs.find((o) => o.is_principal || o.tipo === 'principal') || oabs[0]
  const enderecoDiferente = lawyer.endereco_mesmo_escritorio === false
  const enderecoOffice = enderecoDeOffice(office)
  const enderecoLawyer = enderecoDeLawyer(lawyer)

  return {
    nome_advogado: str(lawyer.name),
    cpf: lawyer.cpf ? mascaraCPF(String(lawyer.cpf)) : '',
    oab_numero: str(principal?.numero || lawyer.oab_number),
    oab_uf: str(principal?.uf || lawyer.oab_uf).toUpperCase() || 'SP',
    endereco_diferente: enderecoDiferente,
    endereco: enderecoDiferente
      ? temEnderecoCompleto(enderecoLawyer)
        ? enderecoLawyer
        : { ...enderecoOffice, ...Object.fromEntries(
            Object.entries(enderecoLawyer).filter(([, v]) => str(v)),
          ) } as EnderecoForm
      : temEnderecoCompleto(enderecoOffice)
        ? enderecoOffice
        : enderecoLawyer,
    email_intimacao: str(office?.email_intimacao || lawyer.email),
    nome_escritorio: str(office?.nome || lawyer.office_name),
    atuo_sem_sociedade: isTipoAutonomo(office, lawyer.atuo_sem_sociedade === true),
    selfie_url: str(lawyer.selfie_url),
    // Prioridade: offices.logo_url → lawyers.logo_url → (UI/Marple)
    logo_url: str(office?.logo_url || lawyer.logo_url),
    telefone: str(office?.telefone || lawyer.whatsapp || lawyer.phone),
    cnpj: str(office?.cnpj),
    oab_sociedade: str(office?.oab_sociedade),
  }
}

export async function carregarPeticaoPrerequisitos(
  supabase: SupabaseClient,
  userId: string,
): Promise<PeticaoPrerequisitosEstado | null> {
  const { data: lawyer, error } = await supabase
    .from('lawyers')
    .select('*')
    .eq('id', userId)
    .maybeSingle()

  if (error || !lawyer) {
    console.error('[peticao-prerequisitos] lawyer:', error?.message)
    return null
  }

  const officeId = (lawyer.office_id as string | null) || null
  let office: Partial<Office> | null = null
  if (officeId) {
    const { data } = await supabase.from('offices').select('*').eq('id', officeId).maybeSingle()
    office = (data as Office) || null
  }

  const { data: oabsData } = await supabase
    .from('lawyer_oabs')
    .select('*')
    .eq('lawyer_id', userId)
    .order('is_principal', { ascending: false })

  const oabs = (oabsData || []) as LawyerOab[]
  const principal = oabs.find((o) => o.is_principal || o.tipo === 'principal') || oabs[0]
  const equipe = await avaliarFazParteDeEquipe(supabase, userId)
  const form = montarFormPrerequisitos({ lawyer: lawyer as Record<string, unknown>, office, oabs })

  // Membro de equipe: nunca autônomo; nome vem do escritório da equipe.
  if (equipe.fazParte) {
    form.atuo_sem_sociedade = false
    const nomeEquipe = equipe.officeNome || str(office?.nome) || str(lawyer.office_name)
    if (nomeEquipe) form.nome_escritorio = nomeEquipe
  }

  const campos = avaliarCamposPeticao(form)

  return {
    completo: prerequisitosCompletos(campos),
    campos,
    form,
    lawyerId: userId,
    officeId: officeId || equipe.officeId,
    oabPrincipalId: principal?.id || null,
    fazParteDeEquipe: equipe.fazParte,
    officeNomeEquipe: equipe.officeNome || str(form.nome_escritorio) || null,
  }
}

export async function salvarPeticaoPrerequisitos(
  supabase: SupabaseClient,
  estado: Pick<
    PeticaoPrerequisitosEstado,
    'lawyerId' | 'officeId' | 'oabPrincipalId' | 'fazParteDeEquipe' | 'officeNomeEquipe'
  >,
  form: PeticaoPrerequisitosForm,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const lawyerId = estado.lawyerId
  const enderecoMesmoEscritorio = !form.endereco_diferente
  const cepDigits = str(form.endereco.cep).replace(/\D/g, '')
  const fazParte = estado.fazParteDeEquipe === true
  // Equipe: força escritório; nome travado (não sobrescreve offices a partir deste modal).
  if (fazParte) {
    form = {
      ...form,
      atuo_sem_sociedade: false,
      nome_escritorio:
        str(estado.officeNomeEquipe) || str(form.nome_escritorio),
    }
  }

  const cpfDigits = str(form.cpf).replace(/\D/g, '')
  const lawyerUpdate: Record<string, unknown> = {
    name: str(form.nome_advogado),
    oab_number: str(form.oab_numero),
    oab_uf: str(form.oab_uf).toUpperCase(),
    endereco_mesmo_escritorio: enderecoMesmoEscritorio,
    atuo_sem_sociedade: form.atuo_sem_sociedade === true,
    selfie_url: str(form.selfie_url) || null,
  }
  if (cpfDigits.length === 11) {
    lawyerUpdate.cpf = mascaraCPF(cpfDigits)
  }
  // Logo opcional do advogado — nunca grava em offices a partir deste fluxo
  if (str(form.logo_url)) {
    lawyerUpdate.logo_url = str(form.logo_url)
  }

  // Endereço opcional: colunas reais cep/endereco/cidade/estado
  // (endereco_* estruturado só após migration)
  if (form.endereco_diferente && temEnderecoCompleto(form.endereco)) {
    lawyerUpdate.cep =
      cepDigits.length === 8 ? mascaraCEP(cepDigits) : str(form.endereco.cep)
    lawyerUpdate.cidade = str(form.endereco.cidade)
    lawyerUpdate.estado = str(form.endereco.uf).toUpperCase()
    lawyerUpdate.endereco = [
      str(form.endereco.logradouro),
      str(form.endereco.numero),
      str(form.endereco.complemento),
      str(form.endereco.bairro),
    ]
      .filter(Boolean)
      .join(', ')
  }

  if (!form.atuo_sem_sociedade && str(form.nome_escritorio)) {
    lawyerUpdate.office_name = str(form.nome_escritorio)
  }

  {
    const { error } = await supabase.from('lawyers').update(lawyerUpdate).eq('id', lawyerId)
    if (error) {
      // Colunas pendentes de migration (atuo_sem_sociedade etc.)
      if (/atuo_sem_sociedade|endereco_|column|does not exist|42703/i.test(error.message || '')) {
        delete lawyerUpdate.atuo_sem_sociedade
        delete lawyerUpdate.endereco_cep
        delete lawyerUpdate.endereco_logradouro
        delete lawyerUpdate.endereco_numero
        delete lawyerUpdate.endereco_complemento
        delete lawyerUpdate.endereco_bairro
        delete lawyerUpdate.endereco_cidade
        delete lawyerUpdate.endereco_uf
        const retry = await supabase.from('lawyers').update(lawyerUpdate).eq('id', lawyerId)
        if (retry.error) return { ok: false, error: retry.error.message }
      } else {
        return { ok: false, error: error.message }
      }
    }
  }

  // OAB principal
  const oabNumero = str(form.oab_numero)
  const oabUf = str(form.oab_uf).toUpperCase()
  if (oabNumero && oabUf) {
    if (estado.oabPrincipalId) {
      const { error } = await supabase
        .from('lawyer_oabs')
        .update({ numero: oabNumero, uf: oabUf, is_principal: true, tipo: 'principal' })
        .eq('id', estado.oabPrincipalId)
      if (error) return { ok: false, error: error.message }
    } else {
      const { data: existentes } = await supabase
        .from('lawyer_oabs')
        .select('id')
        .eq('lawyer_id', lawyerId)
        .limit(1)
      if (existentes && existentes.length > 0) {
        const { error } = await supabase
          .from('lawyer_oabs')
          .update({ numero: oabNumero, uf: oabUf, is_principal: true, tipo: 'principal' })
          .eq('id', existentes[0].id)
        if (error) return { ok: false, error: error.message }
      } else {
        const { error } = await supabase.from('lawyer_oabs').insert({
          lawyer_id: lawyerId,
          numero: oabNumero,
          uf: oabUf,
          tipo: 'principal',
          is_principal: true,
        })
        if (error) return { ok: false, error: error.message }
      }
    }
  }

  // Escritório / perfil institucional
  if (estado.officeId) {
    const autonomo = !fazParte && form.atuo_sem_sociedade === true
    const officeUpdate: Record<string, unknown> = {
      telefone: str(form.telefone) || null,
      cnpj: cnpjSomenteDigitos(form.cnpj) || null,
      oab_sociedade: str(form.oab_sociedade) || null,
      tipo_atuacao: autonomo ? 'autonomo' : 'escritorio',
    }
    if (str(form.email_intimacao)) {
      officeUpdate.email_intimacao = str(form.email_intimacao)
    }
    // Nome do escritório da equipe só o dono/admin edita no Institucional.
    if (!fazParte) {
      if (!autonomo) {
        officeUpdate.nome = str(form.nome_escritorio) || null
      } else if (str(form.nome_advogado)) {
        officeUpdate.nome = str(form.nome_advogado)
      }
    }
    // Endereço opcional: só atualiza o escritório se completo
    if (!form.endereco_diferente && temEnderecoCompleto(form.endereco)) {
      officeUpdate.cep = cepDigits.length === 8 ? mascaraCEP(cepDigits) : str(form.endereco.cep) || null
      officeUpdate.logradouro = str(form.endereco.logradouro) || null
      officeUpdate.numero = str(form.endereco.numero) || null
      officeUpdate.complemento = str(form.endereco.complemento) || null
      officeUpdate.bairro = str(form.endereco.bairro) || null
      officeUpdate.cidade = str(form.endereco.cidade) || null
      officeUpdate.uf = str(form.endereco.uf).toUpperCase() || null
    }
    let { error } = await supabase
      .from('offices')
      .update(officeUpdate)
      .eq('id', estado.officeId)
    if (error && /tipo_atuacao/i.test(error.message || '')) {
      delete officeUpdate.tipo_atuacao
      const retry = await supabase
        .from('offices')
        .update(officeUpdate)
        .eq('id', estado.officeId)
      error = retry.error
    }
    if (error) return { ok: false, error: error.message }
  }

  return { ok: true }
}
