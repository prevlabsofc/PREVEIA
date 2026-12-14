import { validarCpf, validarDataPeticao } from '@/lib/validar-form-peticao'

export type ErrosFormSeguroDefeso = Record<string, string>

function req(v: string | undefined, msg: string): string | null {
  return String(v || '').trim() ? null : msg
}

/**
 * Valida o formulário Seguro-Defeso.
 * Campos de texto livre do advogado (entrevista/teses/síntese) bloqueiam a geração se vazios.
 */
export function validarFormularioSeguroDefeso(
  form: Record<string, string>,
): ErrosFormSeguroDefeso {
  const e: ErrosFormSeguroDefeso = {}
  const put = (k: string, msg: string | null) => {
    if (msg) e[k] = msg
  }

  put('nome', req(form.nome, 'Informe o nome'))
  put('nacionalidade', req(form.nacionalidade, 'Informe a nacionalidade'))
  put('estado_civil', req(form.estado_civil, 'Informe o estado civil'))
  put('profissao', req(form.profissao, 'Informe a profissão'))
  put('nascimento', validarDataPeticao(form.nascimento || '', true, { permitirFuturo: false }))
  put('rg', req(form.rg, 'Informe o RG'))
  put('cpf', validarCpf(form.cpf || '', { obrigatorio: true }))
  put('endereco_completo', req(form.endereco_completo, 'Informe o endereço completo'))
  put(
    'subsecao_judiciaria',
    req(form.subsecao_judiciaria, 'Informe a subseção judiciária/UF'),
  )
  put('protocolo', req(form.protocolo, 'Informe o número do protocolo'))
  put('der', validarDataPeticao(form.der || '', true))
  put(
    'data_indeferimento',
    validarDataPeticao(form.data_indeferimento || '', true),
  )
  put(
    'data_extrato_portal',
    validarDataPeticao(form.data_extrato_portal || '', true),
  )
  put(
    'periodos_beneficios_anteriores',
    req(form.periodos_beneficios_anteriores, 'Informe os períodos de benefícios anteriores'),
  )
  put('anos_domicilio_eleitoral', req(form.anos_domicilio_eleitoral, 'Informe o ano do domicílio eleitoral'))
  put('anos_colonia', req(form.anos_colonia, 'Informe o ano da colônia'))
  put('anos_cei', req(form.anos_cei, 'Informe o ano do CEI'))
  put('anos_rgp', req(form.anos_rgp, 'Informe o ano do RGP'))
  put('colonia', req(form.colonia, 'Informe a colônia'))
  put('data_certificado_mpa', validarDataPeticao(form.data_certificado_mpa || '', true))
  put('data_cadunico', validarDataPeticao(form.data_cadunico || '', true))
  put('data_cei', validarDataPeticao(form.data_cei || '', true))
  put('data_rgp', validarDataPeticao(form.data_rgp || '', true))
  put('numero_rgp', req(form.numero_rgp, 'Informe o número do RGP'))
  put(
    'municipio_comunidade',
    req(form.municipio_comunidade, 'Informe município/comunidade'),
  )
  put(
    'data_domicilio_eleitoral',
    validarDataPeticao(form.data_domicilio_eleitoral || '', true),
  )

  const houveRecurso = String(form.houve_recurso || '').toLowerCase() === 'sim'
  if (houveRecurso) {
    put('numero_recurso', req(form.numero_recurso, 'Informe o número do recurso'))
    put('data_recurso', validarDataPeticao(form.data_recurso || '', true))
    put(
      'data_decisao_recursal',
      validarDataPeticao(form.data_decisao_recursal || '', true),
    )
  } else if (String(form.houve_recurso || '').toLowerCase() !== 'nao') {
    e.houve_recurso = 'Informe se houve recurso (sim/não)'
  }

  const v33 = String(form.variante_33 || '').toUpperCase()
  if (v33 !== 'A' && v33 !== 'B') e.variante_33 = 'Selecione a variante 3.3 (A ou B)'
  if (v33 === 'B') {
    put(
      'justificativa_33',
      req(form.justificativa_33, 'Informe a justificativa do questionário (3.3 B)'),
    )
    put(
      'municipio_uf_eleitoral',
      req(form.municipio_uf_eleitoral, 'Informe o município/UF do domicílio eleitoral'),
    )
    put('nome_comunidade', req(form.nome_comunidade, 'Informe o nome da comunidade'))
  }

  const v34 = String(form.variante_34 || '').toUpperCase()
  if (v34 !== 'A' && v34 !== 'B') e.variante_34 = 'Selecione a variante 3.4 (A ou B)'
  if (v34 === 'B') {
    put('data_fim_vinculo', validarDataPeticao(form.data_fim_vinculo || '', true))
    put('data_retorno', validarDataPeticao(form.data_retorno || '', true))
  }

  const temNotif = String(form.tem_notificacao_orcamentaria || '').toLowerCase()
  if (temNotif !== 'sim' && temNotif !== 'nao') {
    e.tem_notificacao_orcamentaria = 'Informe se há notificação orçamentária'
  }
  if (temNotif === 'sim') {
    put(
      'data_notificacao_orcamentaria',
      validarDataPeticao(form.data_notificacao_orcamentaria || '', true),
    )
  }

  if (!String(form.entrevista_integral || '').trim()) {
    e.entrevista_integral =
      'Cole a entrevista integral (uma pergunta/resposta por parágrafo). Sem isso a peça não pode ser gerada.'
  }
  if (!String(form.teses_individualizadas || '').trim()) {
    e.teses_individualizadas =
      'Preencha as teses individualizadas revisadas pelo advogado.'
  }
  if (!String(form.sintese_respostas_favoraveis || '').trim()) {
    e.sintese_respostas_favoraveis =
      'Preencha a síntese das respostas favoráveis.'
  }

  const pct = String(form.percentual_honorarios || '').trim()
  if (pct) {
    const n = Number(pct.replace(',', '.'))
    if (!Number.isFinite(n) || n <= 0 || n > 100) {
      e.percentual_honorarios = 'Informe um percentual válido (1–100) ou deixe em branco'
    }
  }

  return e
}

export function formSeguroDefesoTemErros(erros: ErrosFormSeguroDefeso): boolean {
  return Object.keys(erros).length > 0
}

/**
 * Chaves do formulário usadas em "Confira estes pontos" (obrigatórios + condicionais
 * aplicáveis). Opcionais (ciclo anterior, abatimento, complemento territorial, %) ficam de fora.
 */
export function camposConsistenciaSeguroDefeso(
  form: Record<string, string>,
): string[] {
  const campos: string[] = [
    'nome',
    'nacionalidade',
    'estado_civil',
    'profissao',
    'nascido_a',
    'nascimento',
    'rg',
    'cpf',
    'endereco_completo',
    'subsecao_judiciaria',
    'protocolo',
    'der',
    'data_indeferimento',
    'data_extrato_portal',
    'periodos_beneficios_anteriores',
    'anos_domicilio_eleitoral',
    'anos_colonia',
    'anos_cei',
    'anos_rgp',
    'colonia',
    'data_certificado_mpa',
    'data_cadunico',
    'data_cei',
    'data_rgp',
    'numero_rgp',
    'municipio_comunidade',
    'data_domicilio_eleitoral',
    'entrevista_integral',
    'teses_individualizadas',
    'sintese_respostas_favoraveis',
  ]

  if (String(form.houve_recurso || '').toLowerCase() === 'sim') {
    campos.push('numero_recurso', 'data_recurso', 'data_decisao_recursal')
  }
  if (String(form.variante_33 || '').toUpperCase() === 'B') {
    campos.push(
      'municipio_uf_eleitoral',
      'nome_comunidade',
      'justificativa_33',
    )
  }
  if (String(form.variante_34 || '').toUpperCase() === 'B') {
    campos.push('data_fim_vinculo', 'data_retorno')
  }
  if (String(form.tem_notificacao_orcamentaria || '').toLowerCase() === 'sim') {
    campos.push('data_notificacao_orcamentaria')
  }

  return campos
}
