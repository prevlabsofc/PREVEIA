/**
 * Monta o objeto aninhado para docxtemplater a partir de cliente + escritório.
 */

import {
  HONORARIOS_KEYS,
  MESES_EXTENSO,
  PLACEHOLDER_CAMPO_VAZIO,
  type HonorarioKey,
} from '@/lib/modelos/constantes'
import {
  formatarHonorarioReais,
  parseValorBrl,
} from '@/lib/modelos/valor-extenso'
import {
  gerarQualificacaoContratada,
  gerarQualificacaoOutorgados,
} from '@/lib/modelos/qualificacao'
import { calcularIdade } from '@/lib/modelos/escolher-procuracao'
import type {
  DadosDocumentosEscritorio,
  DadosPreenchimentoModelo,
} from '@/lib/modelos/tipos-base'
import {
  formatarCepDocumento,
  formatarCpfDocumento,
  formatarTelefoneDocumento,
} from '@/lib/mascaras-documento'

function txt(v: unknown): string {
  // Colapsa quebras — com linebreaks:true no docxtemplater, \n vira parágrafo extra.
  const s = String(v ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return s
}

function dataBr(iso: string | null | undefined): string {
  const s = txt(iso)
  if (!s) return ''
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  const d = new Date(s.includes('T') ? s : `${s}T12:00:00`)
  if (Number.isNaN(d.getTime())) return s
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()}`
}

function enderecoCompleto(c: Record<string, unknown>): string {
  const partes = [
    [txt(c.rua || c.logradouro), txt(c.numero)].filter(Boolean).join(', '),
    txt(c.complemento),
    txt(c.bairro),
    [txt(c.city || c.cidade), txt(c.state || c.uf)].filter(Boolean).join('/'),
    txt(c.cep) ? `CEP ${formatarCepDocumento(txt(c.cep))}` : '',
  ].filter(Boolean)
  if (partes.length) return partes.join(' — ')
  return txt(c.address || c.endereco)
}

function contatoCliente(c: Record<string, unknown>): string {
  const telRaw = txt(c.whatsapp || c.phone || c.telefone)
  const tel = formatarTelefoneDocumento(telRaw)
  const email = txt(c.email)
  if (tel && email) return `${tel} / ${email}`
  return tel || email
}

function rgCliente(c: Record<string, unknown>): string {
  const rg = txt(c.rg)
  const orgao = txt(c.rg_orgao_emissor)
  const uf = txt(c.rg_uf)
  if (!rg) return ''
  if (orgao && uf) return `${rg} ${orgao}/${uf}`
  if (orgao) return `${rg} ${orgao}`
  if (uf) return `${rg}/${uf}`
  return rg
}

function honorariosFormatados(
  h: DadosDocumentosEscritorio['honorarios'] | undefined,
): Record<HonorarioKey, string> {
  const out = {} as Record<HonorarioKey, string>
  for (const key of HONORARIOS_KEYS) {
    const raw = h?.[key]
    const n = parseValorBrl(raw)
    out[key] = n == null ? '' : formatarHonorarioReais(n)
  }
  return out
}

export type MontarDadosInput = {
  cliente: Record<string, unknown>
  office?: Record<string, unknown> | null
  dadosDocumentos?: DadosDocumentosEscritorio | null
  /** Overrides pontuais (chat / formulário). */
  overrides?: {
    beneficio?: string
    objetoProcuracao?: string
    assinaturaCidade?: string
    assinaturaUf?: string
    testemunha1?: { nome?: string; cpf?: string }
    testemunha2?: { nome?: string; cpf?: string }
  }
  agora?: Date
}

export function montarDadosPreenchimento(
  input: MontarDadosInput,
): DadosPreenchimentoModelo {
  const c = input.cliente || {}
  const office = input.office || {}
  const docs: DadosDocumentosEscritorio = {
    ...(input.dadosDocumentos || {}),
  }

  // Fallbacks do cadastro institucional básico
  if (!txt(docs.razao_social)) docs.razao_social = txt(office.nome)
  if (!txt(docs.cnpj)) docs.cnpj = txt(office.cnpj)
  if (!txt(docs.seccional_oab) && txt(office.oab_sociedade)) {
    docs.seccional_oab = txt(office.oab_sociedade)
  }
  if (!docs.sedes?.length) {
    const cidade = txt(office.cidade)
    const uf = txt(office.uf)
    if (cidade || uf || txt(office.logradouro)) {
      docs.sedes = [
        {
          logradouro: txt(office.logradouro),
          numero: txt(office.numero),
          complemento: txt(office.complemento),
          bairro: txt(office.bairro),
          cidade,
          uf,
          cep: txt(office.cep),
          principal: true,
        },
      ]
    }
  }

  const sede =
    (docs.sedes || []).find((s) => s.principal) || (docs.sedes || [])[0]
  const agora = input.agora || new Date()
  const mes = MESES_EXTENSO[agora.getMonth()] || ''

  const idade = calcularIdade(
    txt(c.data_nascimento || c.birth_date) || null,
    agora,
  )

  const qualContratada =
    txt(docs.qualificacao_contratada) || gerarQualificacaoContratada(docs)
  const qualOutorgados =
    txt(docs.qualificacao_outorgados) || gerarQualificacaoOutorgados(docs)

  const t1 = input.overrides?.testemunha1 || docs.testemunha1 || { nome: '', cpf: '' }
  const t2 = input.overrides?.testemunha2 || docs.testemunha2 || { nome: '', cpf: '' }

  return {
    cliente: {
      nome: txt(c.name || c.nome),
      estado_civil: txt(c.estado_civil),
      profissao: txt(c.profession || c.profissao),
      cpf: formatarCpfDocumento(txt(c.cpf)),
      rg: rgCliente(c),
      data_nascimento: dataBr(txt(c.data_nascimento || c.birth_date) || null),
      idade: idade != null ? String(idade) : '',
      endereco_completo: enderecoCompleto(c),
      contato: contatoCliente(c),
    },
    representante: {
      nome: txt(c.representante_nome),
      estado_civil: txt(c.representante_estado_civil),
      cpf: formatarCpfDocumento(txt(c.representante_cpf)),
      rg: txt(c.representante_rg),
      profissao: txt(c.representante_profissao),
      qualidade: txt(c.representante_qualidade),
    },
    rogado: {
      nome: txt(c.rogado_nome),
      cpf: formatarCpfDocumento(txt(c.rogado_cpf)),
      rg: txt(c.rogado_rg),
    },
    testemunha1: {
      nome: txt(t1.nome),
      cpf: formatarCpfDocumento(txt(t1.cpf)),
    },
    testemunha2: {
      nome: txt(t2.nome),
      cpf: formatarCpfDocumento(txt(t2.cpf)),
    },
    contrato: {
      beneficio: txt(input.overrides?.beneficio || c.tipo_beneficio),
    },
    procuracao: {
      objeto: txt(
        input.overrides?.objetoProcuracao ||
          input.overrides?.beneficio ||
          c.tipo_beneficio ||
          'benefício previdenciário ou assistencial',
      ),
    },
    assinatura: {
      cidade: txt(
        input.overrides?.assinaturaCidade || sede?.cidade || office.cidade,
      ),
      uf: txt(input.overrides?.assinaturaUf || sede?.uf || office.uf).toUpperCase(),
      dia: String(agora.getDate()),
      mes,
      ano: String(agora.getFullYear()),
    },
    escritorio: {
      razao_social: txt(docs.razao_social),
      qualificacao_contratada: qualContratada,
      qualificacao_outorgados: qualOutorgados,
      seccional_oab: txt(docs.seccional_oab),
      tabela_oab_referencia: txt(docs.tabela_oab_referencia),
      foro: txt(docs.foro),
      nome_assinatura: txt(docs.nome_assinatura || docs.razao_social),
      rodape: txt(docs.rodape),
    },
    honorarios: honorariosFormatados(docs.honorarios),
  }
}

/** Lista campos vazios relevantes para um kit (contrato + procuração). */
export function listarCamposFaltantes(
  dados: DadosPreenchimentoModelo,
  opts: {
    chaveProcuracao: string
    familia: 'custodio' | 'generico' | 'proprio'
  },
): string[] {
  const faltando: string[] = []
  const c = dados.cliente
  if (!c.nome) faltando.push('cliente.nome')
  if (!c.cpf) faltando.push('cliente.cpf')
  if (!c.rg) faltando.push('cliente.rg')
  if (!c.estado_civil) faltando.push('cliente.estado_civil')
  if (!c.profissao) faltando.push('cliente.profissao')
  if (!c.endereco_completo) faltando.push('cliente.endereco_completo')
  if (!c.data_nascimento) faltando.push('cliente.data_nascimento')

  if (opts.chaveProcuracao === 'procuracao-a-rogo') {
    if (!dados.rogado.nome) faltando.push('rogado.nome')
    if (!dados.rogado.cpf) faltando.push('rogado.cpf')
    if (!dados.testemunha1.nome) faltando.push('testemunha1.nome')
    if (!dados.testemunha2.nome) faltando.push('testemunha2.nome')
  }
  if (opts.chaveProcuracao === 'procuracao-menor-incapaz') {
    if (!dados.representante.nome) faltando.push('representante.nome')
    if (!dados.representante.cpf) faltando.push('representante.cpf')
    if (!dados.representante.qualidade) faltando.push('representante.qualidade')
  }
  if (!dados.contrato.beneficio) faltando.push('contrato.beneficio')

  if (opts.familia === 'generico') {
    if (!dados.escritorio.razao_social) faltando.push('escritorio.razao_social')
    if (!dados.escritorio.qualificacao_contratada) {
      faltando.push('escritorio.qualificacao_contratada')
    }
  }

  return faltando
}

/**
 * Garante strings (nunca null) — docxtemplater + nullGetter.
 * Achata chaves com ponto (`contrato.beneficio`) porque o parser padrão
 * do docxtemplater não resolve objetos aninhados em `{{a.b}}`.
 */
export function dadosParaDocxtemplater(
  dados: DadosPreenchimentoModelo,
): Record<string, unknown> {
  const walk = (v: unknown): unknown => {
    if (v == null) return null
    if (typeof v === 'string') return v.length ? v : null
    if (typeof v === 'number' || typeof v === 'boolean') return v
    if (Array.isArray(v)) return v.map(walk)
    if (typeof v === 'object') {
      const out: Record<string, unknown> = {}
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        out[k] = walk(val)
      }
      return out
    }
    return null
  }
  const nested = walk(dados) as Record<string, unknown>
  const flat: Record<string, unknown> = { ...nested }
  const flatten = (obj: Record<string, unknown>, prefix: string) => {
    for (const [k, val] of Object.entries(obj)) {
      const key = prefix ? `${prefix}.${k}` : k
      if (val != null && typeof val === 'object' && !Array.isArray(val)) {
        flatten(val as Record<string, unknown>, key)
      } else {
        flat[key] = val
      }
    }
  }
  flatten(nested, '')
  return flat
}

export { PLACEHOLDER_CAMPO_VAZIO }
