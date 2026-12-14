/**
 * Monta EntradaFolhaRosto a partir do form + dados de escritório (mesma origem da petição).
 */

import type { Office } from '@/lib/escritorio'
import {
  formatarCepDocumento,
  formatarTelefoneDocumento,
} from '@/lib/mascaras-documento'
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

/** OAB só com número; nunca "OAB/MA" sem inscrição. */
export function formatarOabFolha(
  uf?: string | null,
  numero?: string | null,
): string {
  const u = t(uf).toUpperCase()
  const n = t(numero)
  if (u && n) return `OAB/${u} nº ${n}`
  if (n) return `OAB nº ${n}`
  return ''
}

/**
 * Linha de assinatura petição/folha: "Nome – OAB/UF nº 12345".
 * `oab` já formatado (formatarOabFolha) ou texto livre.
 */
export function formatarLinhaAdvogadoAssinatura(
  nome?: string | null,
  oab?: string | null,
): string {
  const n = t(nome)
  if (!n) return ''
  const o = t(oab)
  return o ? `${n} – ${o}` : n
}

export function extrasFolhaDoForm(form: Record<string, string>): ExtrasFolhaRosto {
  const provas: Partial<ProvasFolhaRosto> = {}
  const rgp = flagSim(form, 'prova_rgp')
  const cei = flagSim(form, 'prova_cei')
  const reapFlag = flagSim(form, 'prova_reap_daes')
  const hist = flagSim(form, 'prova_historico_sd')
  const cnisFlag = flagSim(form, 'prova_cnis_ctps')
  const cad = flagSim(form, 'prova_cadunico')
  const eleiFlag = flagSim(form, 'prova_eleitoral_territorial')
  const adm = flagSim(form, 'prova_administrativa')
  if (rgp !== undefined) provas.rgp = rgp
  if (cei !== undefined) provas.cei = cei
  if (hist !== undefined) provas.historicoSd = hist
  if (cad !== undefined) provas.cadUnico = cad
  if (adm !== undefined) provas.administrativa = adm

  // Anexo §6 → quadro 05 (flags explícitas do questionário, se preenchidas)
  const reapAnexo = flagSim(form, 'reap')
  const daesAnexo = flagSim(form, 'daes')
  if (reapFlag !== undefined) provas.reapDaes = reapFlag
  else if (reapAnexo === true || daesAnexo === true) provas.reapDaes = true
  else if (reapAnexo === false && daesAnexo === false) provas.reapDaes = false
  else if (t(form.data_reap) || t(form.data_daes)) provas.reapDaes = true

  const cnisAnexo = flagSim(form, 'cnis_ctps')
  if (cnisFlag !== undefined) provas.cnisCtps = cnisFlag
  else if (cnisAnexo !== undefined) provas.cnisCtps = cnisAnexo

  const eleiAnexo = flagSim(form, 'documentacao_eleitoral')
  if (eleiFlag !== undefined) provas.eleitoralTerritorial = eleiFlag
  else if (eleiAnexo !== undefined) provas.eleitoralTerritorial = eleiAnexo

  return {
    perfilEscolaridade: t(form.perfil_escolaridade) || undefined,
    sinteseIndeferimentos:
      t(form.sintese_indeferimentos) ||
      t(form.motivo_efetivo_negativa) ||
      undefined,
    poderesProcuracao:
      t(form.poderes_procuracao) || t(form.procuracao) || undefined,
    renunciaExcedente: t(form.renuncia_excedente) || undefined,
    destaqueContrato:
      t(form.destaque_contrato) || t(form.contrato) || undefined,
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
  const nomeEscritorio = t(office?.nome)
  const cepFmt =
    formatarCepDocumento(office?.cep) || t(office?.cep) || undefined
  const endereco =
    formatarEnderecoSobre({
      logradouro: office?.logradouro,
      numero: office?.numero,
      complemento: office?.complemento,
      bairro: office?.bairro,
      cidade: office?.cidade,
      uf: office?.uf,
      cep: cepFmt,
    }) || ''
  if (!endereco) faltantes.push('endereço do escritório')

  const telRaw = t(office?.telefone) || t(opts.telefoneExtra)
  const telefones = formatarTelefoneDocumento(telRaw) || telRaw
  if (!telefones) faltantes.push('telefone do escritório')

  const email =
    t(office?.email_intimacao) ||
    t(office?.email_comercial) ||
    t(opts.emailExtra)
  if (!email) faltantes.push('e-mail do escritório')

  // Logo ausente: NÃO entra em faltantes/pendências (não bloqueia).
  // Aviso vai para o Relatório de Conferência via gerarFolhaRostoDocx.avisos.

  const nomeEscNorm = nomeEscritorio.toLowerCase()
  const advogados = opts.advogados
    .filter((a) => t(a.nome))
    .filter((a) => !nomeEscNorm || t(a.nome).toLowerCase() !== nomeEscNorm)
    .map((a) => ({ nome: t(a.nome), oab: t(a.oab) }))
  if (!advogados.length) faltantes.push('advogados / OAB')

  return {
    nome: nomeEscritorio || undefined,
    advogados,
    endereco,
    telefones,
    email,
    logoUrl: t(office?.logo_url) || undefined,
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
