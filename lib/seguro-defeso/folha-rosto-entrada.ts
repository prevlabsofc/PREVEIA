/**
 * Monta EntradaFolhaRosto a partir do form + dados de escritório (mesma origem da petição).
 */

import type { Office } from '@/lib/escritorio'
import { formatarEnderecoSobre } from '@/lib/sobre-escritorio/formatar-endereco'
import type { DadosSeguroDefeso } from '@/lib/seguro-defeso/tipos'
import type {
  EntradaFolhaRosto,
  EscritorioFolhaRosto,
  ExtrasFolhaRosto,
  ProvasFolhaRosto,
} from '@/lib/seguro-defeso/folha-rosto-valores'

function t(s: string | undefined | null): string {
  return String(s || '').trim()
}

function flagSim(form: Record<string, string>, key: string): boolean | undefined {
  const v = String(form[key] || '').toLowerCase()
  if (v === 'sim') return true
  if (v === 'nao' || v === 'não') return false
  return undefined
}

export function extrasFolhaDoForm(form: Record<string, string>): ExtrasFolhaRosto {
  const provas: Partial<ProvasFolhaRosto> = {}
  const rgp = flagSim(form, 'prova_rgp')
  const cei = flagSim(form, 'prova_cei')
  const reap = flagSim(form, 'prova_reap_daes')
  const hist = flagSim(form, 'prova_historico_sd')
  const cnis = flagSim(form, 'prova_cnis_ctps')
  const cad = flagSim(form, 'prova_cadunico')
  const elei = flagSim(form, 'prova_eleitoral_territorial')
  const adm = flagSim(form, 'prova_administrativa')
  if (rgp !== undefined) provas.rgp = rgp
  if (cei !== undefined) provas.cei = cei
  if (reap !== undefined) provas.reapDaes = reap
  if (hist !== undefined) provas.historicoSd = hist
  if (cnis !== undefined) provas.cnisCtps = cnis
  if (cad !== undefined) provas.cadUnico = cad
  if (elei !== undefined) provas.eleitoralTerritorial = elei
  if (adm !== undefined) provas.administrativa = adm

  return {
    perfilEscolaridade: t(form.perfil_escolaridade) || undefined,
    sinteseIndeferimentos: t(form.sintese_indeferimentos) || undefined,
    poderesProcuracao: t(form.poderes_procuracao) || undefined,
    renunciaExcedente: t(form.renuncia_excedente) || undefined,
    destaqueContrato: t(form.destaque_contrato) || undefined,
    destaqueContratoPedido: t(form.destaque_contrato_pedido) || undefined,
    provas: Object.keys(provas).length ? provas : undefined,
  }
}

export function escritorioFolhaDeOffice(opts: {
  office?: Partial<Office> | null
  advogados: { nome: string; oab: string }[]
  telefoneExtra?: string | null
  emailExtra?: string | null
}): EscritorioFolhaRosto {
  const office = opts.office || null
  const faltantes: string[] = []
  const endereco =
    formatarEnderecoSobre({
      logradouro: office?.logradouro,
      numero: office?.numero,
      complemento: office?.complemento,
      bairro: office?.bairro,
      cidade: office?.cidade,
      uf: office?.uf,
      cep: office?.cep,
    }) || ''
  if (!endereco) faltantes.push('endereço do escritório')

  const telefones = t(office?.telefone) || t(opts.telefoneExtra)
  if (!telefones) faltantes.push('telefone do escritório')

  const email =
    t(office?.email_intimacao) ||
    t(office?.email_comercial) ||
    t(opts.emailExtra)
  if (!email) faltantes.push('e-mail do escritório')

  if (!t(office?.logo_url)) faltantes.push('logo do cabeçalho')

  const advogados = opts.advogados.filter((a) => t(a.nome))
  if (!advogados.length) faltantes.push('advogados / OAB')

  return {
    advogados,
    endereco,
    telefones,
    email,
    faltantes,
  }
}

export function montarEntradaFolhaRosto(opts: {
  dados: DadosSeguroDefeso
  form: Record<string, string>
  office?: Partial<Office> | null
  advogados: { nome: string; oab: string }[]
  telefoneExtra?: string | null
  emailExtra?: string | null
}): EntradaFolhaRosto {
  return {
    dados: opts.dados,
    escritorio: escritorioFolhaDeOffice({
      office: opts.office,
      advogados: opts.advogados.length
        ? opts.advogados
        : opts.dados.advogadosAssinatura,
      telefoneExtra: opts.telefoneExtra,
      emailExtra: opts.emailExtra,
    }),
    extras: extrasFolhaDoForm(opts.form),
  }
}
