/**
 * Classifica anexos da petição e mapeia campos extraídos → form_data.
 * Sem enviar conteúdo a logs nem à memória da IA (só uso pontual na extração).
 */

export type TipoAnexoPeticao =
  | 'cnis'
  | 'certidao_nascimento'
  | 'indeferimento'
  | 'cadunico'
  | 'rgp'
  | 'declaracao_sindicato'
  | 'autodeclaracao'
  | 'comprovante_residencia'
  | 'procuracao'
  | 'documento_identidade'
  | 'outro'

export const LABEL_TIPO_ANEXO: Record<TipoAnexoPeticao, string> = {
  cnis: 'CNIS',
  certidao_nascimento: 'Certidão de nascimento',
  indeferimento: 'Indeferimento',
  cadunico: 'CadÚnico',
  rgp: 'RGP',
  declaracao_sindicato: 'Declaração do sindicato',
  autodeclaracao: 'Autodeclaração',
  comprovante_residencia: 'Comprovante de residência',
  procuracao: 'Procuração',
  documento_identidade: 'Documento de identidade',
  outro: 'Documento',
}

/** Descrição para lista de provas na petição / folha. */
export const DESCRICAO_PROVA: Record<TipoAnexoPeticao, string> = {
  cnis: 'CNIS — Cadastro Nacional de Informações Sociais',
  certidao_nascimento: 'Certidão de nascimento da criança',
  indeferimento: 'Comunicado de indeferimento do INSS',
  cadunico: 'Comprovante de inscrição no CadÚnico',
  rgp: 'Registro Geral da Pesca (RGP)',
  declaracao_sindicato: 'Declaração do sindicato',
  autodeclaracao: 'Autodeclaração da parte autora',
  comprovante_residencia: 'Comprovante de residência',
  procuracao: 'Procuração ad judicia',
  documento_identidade: 'Documento de identidade',
  outro: 'Documento juntado aos autos',
}

export function detectarTipoAnexo(opts: {
  nome: string
  texto?: string | null
  tipoIa?: string | null
}): TipoAnexoPeticao {
  const nome = String(opts.nome || '').toLowerCase()
  const texto = String(opts.texto || '').slice(0, 4000).toLowerCase()
  const tipoIa = String(opts.tipoIa || '').toLowerCase()
  const blob = `${nome} ${texto} ${tipoIa}`

  if (/\bcnis\b|nit\b|pispasep/.test(blob)) return 'cnis'
  if (/certid[aã]o\s+de\s+nascimento|nascido\s+vivo|matr[ií]cula/.test(blob)) {
    return 'certidao_nascimento'
  }
  if (/indefer|comunicado\s+de\s+decis|n[aã]o\s+reconhec/.test(blob)) {
    return 'indeferimento'
  }
  if (/cad[uú]nico|cadastro\s+[uú]nico/.test(blob)) return 'cadunico'
  if (/\brgp\b|registro\s+geral\s+da\s+pesca|pescador/.test(blob)) return 'rgp'
  if (/sindicato|col[oô]nia\s+de\s+pescador/.test(blob)) {
    return 'declaracao_sindicato'
  }
  if (/autodeclara|declara[cç][aã]o\s+da\s+parte/.test(blob)) {
    return 'autodeclaracao'
  }
  if (/comprovante\s+de\s+resid|conta\s+de\s+(luz|água|agua|energia)/.test(blob)) {
    return 'comprovante_residencia'
  }
  if (/procura[cç][aã]o/.test(blob)) return 'procuracao'
  if (/\brg\b|\bcnh\b|identidade|cpf/.test(blob) && /documento/.test(nome)) {
    return 'documento_identidade'
  }
  if (tipoIa.includes('cnis')) return 'cnis'
  if (tipoIa.includes('certid')) return 'certidao_nascimento'
  return 'outro'
}

export type CampoExtraido = {
  campo: string
  rotulo: string
  valor: string
}

/** Heurísticas locais (sem IA) a partir do texto extraído. */
export function extrairCamposDoTexto(
  tipo: TipoAnexoPeticao,
  texto: string,
): CampoExtraido[] {
  const t = String(texto || '')
  const out: CampoExtraido[] = []

  function push(campo: string, rotulo: string, valor: string | null | undefined) {
    const v = String(valor || '').trim()
    if (!v) return
    if (out.some((c) => c.campo === campo)) return
    out.push({ campo, rotulo, valor: v })
  }

  const cpf = t.match(/\b(\d{3}\.?\d{3}\.?\d{3}-?\d{2})\b/)
  if (cpf) push('cpf', 'CPF', cpf[1])

  const nb = t.match(/\bNB\s*[:nº°.]?\s*(\d{7,12})\b/i)
  if (nb) push('nb', 'NB', nb[1])

  if (tipo === 'certidao_nascimento') {
    const nasc =
      t.match(
        /nascid[oa]\s+em\s+(\d{1,2}\/\d{1,2}\/\d{4})/i,
      ) ||
      t.match(
        /data\s+d[eo]\s+nascimento[:\s]+(\d{1,2}\/\d{1,2}\/\d{4})/i,
      )
    if (nasc) {
      push('data_nascimento_crianca', 'Data de nascimento da criança', nasc[1])
      push('data_parto', 'Data do parto', nasc[1])
    }
    const nomeCrianca =
      t.match(
        /(?:nome\s+(?:do\s+)?(?:registrado|criança|crianca|filho|filha)|nasceu)[:\s]+([A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇa-záéíóúâêôãõç' ]{3,80})/,
      ) ||
      t.match(
        /registrad[oa]\s+(?:com\s+o\s+nome\s+de\s+)?([A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇa-záéíóúâêôãõç' ]{3,80})/,
      )
    if (nomeCrianca) {
      push('nome_crianca', 'Nome da criança', nomeCrianca[1].trim())
    }
  }

  if (tipo === 'cnis') {
    const nit = t.match(/\bNIT\s*[:.]?\s*([\d.\/-]+)/i)
    if (nit) push('nit', 'NIT', nit[1])
  }

  if (tipo === 'indeferimento') {
    const dataInd =
      t.match(/indeferid[oa]\s+em\s+(\d{1,2}\/\d{1,2}\/\d{4})/i) ||
      t.match(/data\s+d[ao]\s+indeferimento[:\s]+(\d{1,2}\/\d{1,2}\/\d{4})/i)
    if (dataInd) push('data_indeferimento', 'Data do indeferimento', dataInd[1])
  }

  if (tipo === 'rgp') {
    const rgp = t.match(/\bRGP\s*[:nº°.]?\s*([\d./-]+)/i)
    if (rgp) push('rgp', 'RGP', rgp[1])
  }

  const nome =
    t.match(
      /nome\s+completo[:\s]+([A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇa-záéíóúâêôãõç' ]{5,90})/i,
    )
  if (nome && (tipo === 'documento_identidade' || tipo === 'outro')) {
    push('nome', 'Nome', nome[1].trim())
  }

  return out
}

export type ConflitoCampo = {
  campo: string
  rotulo: string
  atual: string
  documento: string
  status: 'vazio' | 'igual' | 'conflito'
}

export function compararCamposComForm(
  form: Record<string, string>,
  extraidos: CampoExtraido[],
): ConflitoCampo[] {
  return extraidos.map((e) => {
    const atual = String(form[e.campo] || '').trim()
    if (!atual || /^\[(?:COMPLETAR|PENDENTE):/i.test(atual)) {
      return {
        campo: e.campo,
        rotulo: e.rotulo,
        atual,
        documento: e.valor,
        status: 'vazio' as const,
      }
    }
    const norm = (s: string) =>
      s.replace(/\D/g, '').toLowerCase() || s.trim().toLowerCase()
    if (norm(atual) === norm(e.valor) || atual === e.valor) {
      return {
        campo: e.campo,
        rotulo: e.rotulo,
        atual,
        documento: e.valor,
        status: 'igual' as const,
      }
    }
    return {
      campo: e.campo,
      rotulo: e.rotulo,
      atual,
      documento: e.valor,
      status: 'conflito' as const,
    }
  })
}
