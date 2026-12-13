/**
 * Gera qualificacao_contratada e qualificacao_outorgados no formato do Custódio.
 */

import type {
  DadosDocumentosEscritorio,
  SedeDocumento,
  SocioDocumento,
} from '@/lib/modelos/tipos-base'

function txt(v: unknown): string {
  return String(v ?? '').trim()
}

function formatarSede(s: SedeDocumento): string {
  const rua = [txt(s.logradouro), s.numero ? `nº ${txt(s.numero)}` : '']
    .filter(Boolean)
    .join(', ')
  const comp = txt(s.complemento)
  const bairro = txt(s.bairro)
  const cidadeUf = [txt(s.cidade), txt(s.uf)].filter(Boolean).join('-')
  const cep = txt(s.cep) ? `CEP: ${txt(s.cep)}` : ''
  return [rua, comp, bairro, cidadeUf, cep].filter(Boolean).join(', ')
}

function formatarOabs(socio: SocioDocumento): string {
  const oabs = (socio.oabs || []).filter((o) => txt(o.numero) && txt(o.uf))
  if (!oabs.length) return ''
  if (oabs.length === 1) {
    const o = oabs[0]!
    return `OAB/${txt(o.uf).toUpperCase()} ${txt(o.numero)}`
  }
  return oabs
    .map((o, i) => {
      const uf = txt(o.uf).toUpperCase()
      const num = txt(o.numero)
      if (i === 0) return `OAB/${uf} ${num}`
      return `OAB/${uf} nº ${num}`
    })
    .join(', ')
}

function formatarSocio(socio: SocioDocumento, index: number): string {
  const nome = txt(socio.nome).toUpperCase()
  const oabs = formatarOabs(socio)
  if (index === 0) {
    return oabs ? `${nome} ${oabs}` : nome
  }
  return oabs ? `${nome}, com ${oabs}` : nome
}

/**
 * Ex.: "Sociedade de Advogados constituída sob o nº 886/2016 - OAB/PA, com CNPJ Nº …,
 * representada legalmente pelos Sócios Fundadores …, com sede no Pará, à …"
 */
export function gerarQualificacaoContratada(
  d: DadosDocumentosEscritorio,
): string {
  const registro = txt(d.registro_sociedade)
  const seccional = txt(d.seccional_oab).toUpperCase() || 'OAB'
  const cnpj = txt(d.cnpj)
  const socios = (d.socios || []).filter((s) => txt(s.nome))
  const sede =
    (d.sedes || []).find((s) => s.principal) || (d.sedes || [])[0] || null

  const partes: string[] = []

  if (registro) {
    partes.push(
      `Sociedade de Advogados constituída sob o nº ${registro}${seccional ? ` - ${seccional.includes('OAB') ? seccional : `OAB/${seccional}`}` : ''}`,
    )
  } else if (seccional) {
    partes.push(
      `Sociedade de Advogados (${seccional.includes('OAB') ? seccional : `OAB/${seccional}`})`,
    )
  } else {
    partes.push('Sociedade de Advogados')
  }

  if (cnpj) {
    partes.push(`com CNPJ Nº ${cnpj}`)
  }

  if (socios.length) {
    const rotulo =
      socios.length === 1
        ? 'representada legalmente pelo Sócio'
        : 'representada legalmente pelos Sócios Fundadores'
    const lista = socios.map((s, i) => formatarSocio(s, i)).join(' e ')
    partes.push(`${rotulo} ${lista}`)
  }

  if (sede) {
    const uf = txt(sede.uf).toUpperCase()
    const estadoNome = uf ? `no ${uf}` : ''
    const end = formatarSede(sede)
    if (end) {
      partes.push(
        estadoNome
          ? `com sede ${estadoNome}, à ${end}`
          : `com sede à ${end}`,
      )
    }
  }

  return partes.join(', ')
}

/**
 * Texto dos OUTORGADOS na procuração (advogados/sócios + escritório).
 */
export function gerarQualificacaoOutorgados(
  d: DadosDocumentosEscritorio,
): string {
  const razao = txt(d.razao_social)
  const socios = (d.socios || []).filter((s) => txt(s.nome))
  const sede =
    (d.sedes || []).find((s) => s.principal) || (d.sedes || [])[0] || null

  const partesAdv = socios.map((s) => {
    const bits = [txt(s.nome).toUpperCase()]
    if (txt(s.nacionalidade)) bits.push(txt(s.nacionalidade).toLowerCase())
    if (txt(s.estado_civil)) bits.push(txt(s.estado_civil).toLowerCase())
    const oabs = formatarOabs(s)
    if (oabs) bits.push(`inscrito(a) na ${oabs}`)
    return bits.filter(Boolean).join(', ')
  })

  let texto = ''
  if (partesAdv.length) {
    texto = partesAdv.join('; ')
  }
  if (razao) {
    const end = sede ? formatarSede(sede) : ''
    const soc = texto
      ? `${texto}; integrantes de ${razao}`
      : `integrantes de ${razao}`
    texto = end ? `${soc}, com sede à ${end}` : soc
  }
  return texto
}

export function preencherQualificacoes(
  d: DadosDocumentosEscritorio,
): DadosDocumentosEscritorio {
  return {
    ...d,
    qualificacao_contratada: gerarQualificacaoContratada(d),
    qualificacao_outorgados: gerarQualificacaoOutorgados(d),
  }
}
