import {
  formatarLocalData,
  resolverLocalAdvogado,
} from '@/lib/peticao-export'
import {
  FUND_ADI_2110_2111,
  FUND_TEMA_533_STJ,
  TESE_CARENCIA_SM_RURAL,
  motivoIndeferimentoEhCarencia,
  CITACOES_PERMITIDAS_SM,
  REF_SM_ART_71,
  REF_SM_ART_39_PU,
  REF_SM_CF_7_XVIII,
} from '@/lib/peticoes/fundamentos'
import { textoQualificacaoInssFixa } from '@/lib/peticoes/inss'
import {
  blocoPromptDocsProvaRural,
  detectarDocsProvaAtividadeRural,
  type DocProvaRural,
} from '@/lib/peticoes/provas-rurais-sm'
import { textoPromptCitacoesPermitidas } from '@/lib/legal/referencias'
import {
  ERRO_DATA_FATO_AUSENTE,
  valorCausaSalarioMaternidade,
} from '@/lib/salario-minimo'
import {
  bairroJaContidoNoLogradouro,
  formatarEnderecoAutorPeticao,
  formatarMunicipioUfAutor,
} from '@/lib/formatar-endereco'
import { buscarSubsecao, formatarSubsecaoUf } from '@/lib/jurisdicao/subsecoes'
import { labelTrf, trfPorUf } from '@/lib/jurisdicao/trf'
import {
  PENDENTE_AFASTAMENTO_GESTACAO_PETICAO,
  PENDENTE_TRABALHO_FORA_PETICAO,
  lerDataRecursoSm,
  lerProtocoloRecursoSm,
  resolverHouveRecursoSm,
} from '@/lib/agentes/sm-rural-campos'
import {
  subtituloSmPorSexoEAtividade,
  tipoAcaoSmPorSexo,
} from '@/lib/peticao-sm-rural'
import {
  blocoPromptTesesSeguradoEspecial,
  resolverCenarioTeseSeguradoEspecial,
} from '@/lib/agentes/atividade-segurado-especial'

function lerCampo(fd: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const v = fd[k]
    if (v != null && String(v).trim()) return String(v).trim()
  }
  return ''
}

export type SystemPromptParts = {
  /** Regras + modelo/template estável (cache Anthropic ephemeral). */
  cacheable: string
  /** Advogado, domicílio, valores e variáveis do caso (mudam a cada geração). */
  dynamic: string
}

/**
 * Separa o system prompt em parte cacheável (template) e dinâmica (caso).
 * Usado por /api/gerar-documento com cache_control: { type: "ephemeral" }.
 */
export function getSystemPromptParts(
  agentType: string,
  adv: any,
  cli: any,
  formData?: Record<string, unknown> | null,
): SystemPromptParts {
  const local = resolverLocalAdvogado(adv)
  const exemploLocalData = formatarLocalData(adv)
  const cidadeUfInstrucao = local.cidade
    ? `use exatamente "${local.localFormatado}" (nunca omita a cidade; nunca escreva só "/${local.uf}" ou só "${local.uf}")`
    : local.uf
      ? `a cidade do escritório não está cadastrada — use apenas "${local.uf}" (ex.: "${local.uf}, 16 de julho de 2025"), NUNCA escreva "/${local.uf}" nem "undefined/${local.uf}"`
      : 'use [Cidade]/[UF] apenas se os dados forem conhecidos; não invente cidade'

  const fd = formData && typeof formData === 'object' ? formData : {}
  const municipioAutor = lerCampo(
    fd,
    'autor_municipio',
    'municipio',
    'cidade',
    'city',
  )
  const ufAutor = lerCampo(fd, 'autor_uf', 'uf', 'state', 'estado').toUpperCase()
  const bairroAutor = lerCampo(fd, 'autor_bairro', 'bairro')
  const zonaAutor = lerCampo(fd, 'autor_zona', 'zona', 'zone').toLowerCase()
  const logradouroAutor = lerCampo(
    fd,
    'autor_logradouro',
    'logradouro',
    'rua',
    'address',
  )
  const enderecoAutor =
    formatarEnderecoAutorPeticao(fd as Record<string, string>) ||
    lerCampo(fd, 'endereco')
  const municipioUfAutor =
    formatarMunicipioUfAutor(fd as Record<string, string>) ||
    (municipioAutor && ufAutor ? `${municipioAutor}/${ufAutor}` : '')
  const bairroDuplicadoNoLogradouro =
    Boolean(bairroAutor) &&
    bairroJaContidoNoLogradouro(logradouroAutor, bairroAutor)
  const subsecaoForm =
    formatarSubsecaoUf(
      lerCampo(fd, 'subsecao_judiciaria', 'subsecao'),
      ufAutor || local.uf,
    ) ||
    (municipioAutor && ufAutor
      ? buscarSubsecao(municipioAutor, ufAutor) || ''
      : '')

  const juizoCompetente =
    subsecaoForm ||
    (municipioAutor && ufAutor
      ? `${municipioAutor}/${ufAutor}`
      : '[Subseção]/[UF]')

  const oabNumero =
    lerCampo(fd, 'oab_number') || String(adv?.oab_number || '')
  const oabUf =
    lerCampo(fd, 'oab_uf').toUpperCase() || String(adv?.oab_uf || '')
  const trfForm =
    lerCampo(fd, 'trf', 'tribunal').toUpperCase() ||
    trfPorUf(ufAutor) ||
    ''
  const trfLabel = trfForm ? labelTrf(trfForm) : '(informar TRF pela UF do cliente)'

  const advDados = `
DADOS DO ADVOGADO (use obrigatoriamente no cabeçalho e pedidos):
  Nome: ${adv?.name || ''}
  OAB: ${oabNumero}/${oabUf}
  Email: ${adv?.email || ''}
  WhatsApp: ${adv?.whatsapp || ''}
  Cidade do escritório: ${local.cidade || '(não cadastrada)'}
  UF do escritório: ${local.uf || ''}
  Local formatado (escritório): ${local.localFormatado || '(incompleto)'}
  Exemplo de linha de local/data: ${exemploLocalData}
  Tribunal (TRF): ${trfLabel}
  Honorários: ${adv?.honorarios_pct ?? ''}%

SEPARAÇÃO OBRIGATÓRIA — CIDADE DO ESCRITÓRIO vs SUBSEÇÃO COMPETENTE:
  - Cidade do escritório (${local.localFormatado || '[Cidade]/[UF]'}): SOMENTE assinatura (local/data), endereço profissional do advogado para intimações e rodapé.
  - Subseção judiciária COMPETENTE (domicílio da parte autora): "${juizoCompetente}"
  - Tribunal Regional Federal: ${trfLabel} (competência pela UF do domicílio da parte autora — NÃO use TRF fixo do escritório).
  - Endereçamento JEF (obrigatório, SEM a palavra Comarca) — use EXATAMENTE a subseção do formulário, NUNCA a cidade do escritório:
    "AO JUÍZO FEDERAL DO JUIZADO ESPECIAL FEDERAL DA SUBSEÇÃO JUDICIÁRIA DE ${juizoCompetente}"
  - PROIBIDO substituir a subseção competente pela cidade do escritório (${local.localFormatado || 'escritório'}).
  - Assinatura (local/data): ${cidadeUfInstrucao}
  - Formato da linha de assinatura: "${local.localFormatado || '[Cidade]/[UF]'}, [data por extenso]."

DOMICÍLIO DA PARTE AUTORA (qualificação e competência territorial JEF):
  - Endereço COMPLETO (valor FIXO — reproduzir EXATAMENTE, sem reescrever, sem acrescentar bairro/povoado extra, CEP no formato 00000-000 sem ponto): ${enderecoAutor || '(preencher com os campos do formulário)'}
  - Município/UF (menções posteriores à qualificação): ${municipioUfAutor || '(informar)'}
  - Bairro/comunidade/povoado: ${bairroDuplicadoNoLogradouro ? '(já contido no logradouro — NÃO repetir)' : bairroAutor || '(se informado)'}
  - Zona: ${zonaAutor || '(se informada)'}
  - Subseção judiciária: ${juizoCompetente}
  - TRF: ${trfLabel}`

  const dataParto =
    String(fd.data_nascimento_crianca || fd.data_parto || '').trim() || null
  const sexoCriancaRaw = String(fd.sexo_crianca || '').trim().toLowerCase()
  const sexoAutorRaw = String(
    fd.sexo_parte_autora ||
      fd.sexo_autor ||
      fd.sexo ||
      cli?.sexo ||
      cli?.genero ||
      '',
  )
    .trim()
    .toLowerCase()
  const docsProvaRural = detectarDocsProvaAtividadeRural(
    fd.provas,
    fd.docs_anexados,
    fd.documentos_anexados,
    fd.anexos_cliente,
  )

  // SM rural: template/regras estáveis em cacheable; variáveis do caso em dynamic.
  if (agentType === 'salario-maternidade-rural') {
    const smParts = buildPromptSalMatRuralParts(
      dataParto,
      sexoCriancaRaw,
      sexoAutorRaw,
      {
        juizoCompetente,
        cidadeEscritorio: local.localFormatado,
        enderecoAutor,
        municipioAutor,
        ufAutor,
        bairroAutor,
        zonaAutor,
        bairroDuplicadoNoLogradouro,
        municipioUfAutor,
        motivoInss: lerCampo(fd, 'motivo_inss', 'motivo_indeferimento', 'motivo'),
        nomeParteAutora: lerCampo(fd, 'nome', 'nome_completo', 'name'),
        atividade: lerCampo(
          fd,
          'profession',
          'profissao',
          'atividade',
          'ocupacao',
        ),
        atividadeSeguradoEspecial: lerCampo(
          fd,
          'atividade_segurado_especial',
        ),
        trabalhoForaAtividadeRural: lerCampo(
          fd,
          'trabalho_fora_atividade_rural',
          'local_atividade',
        ),
        docsProvaRural,
        houveRecurso: resolverHouveRecursoSm(fd),
        protocoloRecurso: lerProtocoloRecursoSm(fd),
        dataRecurso: lerDataRecursoSm(fd),
      },
    )
    return {
      cacheable:
        REGRAS_FATOS + smParts.cacheable + REGRAS_CITACOES + LEMBRETE_FATOS,
      dynamic: `${advDados}\n\n${smParts.dynamic}`,
    }
  }

  const oabDocNumero =
    lerCampo(fd, 'oab_number', 'oab_numero') || String(adv?.oab_number || '')
  const oabDocUf =
    lerCampo(fd, 'oab_uf').toUpperCase() || String(adv?.oab_uf || '').toUpperCase()
  const escritorioDoc =
    lerCampo(fd, 'office_name', 'nome_escritorio') ||
    String(adv?.office_name || adv?.name || '')

  if (
    agentType === 'contrato' ||
    agentType.startsWith('contrato-honorarios') ||
    agentType === 'modelo-contrato-honorarios'
  ) {
    const partesContrato = `
IDENTIDADE PARA ESTE CONTRATO (use exatamente):
  Advogado(a): ${adv?.name || ''}
  OAB: ${oabDocNumero}/${oabDocUf || '[UF]'}
  Escritório: ${escritorioDoc}
  Email: ${adv?.email || ''}
  Telefone/WhatsApp: ${adv?.whatsapp || adv?.phone || ''}
  Cidade do escritório (assinatura): ${local.localFormatado || '[Cidade]/[UF]'}
`
    return {
      cacheable: PROMPT_CONTRATO_HONORARIOS_CACHEABLE,
      dynamic: `${partesContrato}\n${advDados}`,
    }
  }

  if (
    agentType === 'procuracao' ||
    agentType === 'procuracao-inss' ||
    agentType.startsWith('procuracao')
  ) {
    const partesProc = `
IDENTIDADE PARA ESTA PROCURAÇÃO (use exatamente):
  Outorgado(a): ${adv?.name || ''}
  OAB: ${oabDocNumero}/${oabDocUf || '[UF]'}
  Escritório: ${escritorioDoc}
  Email: ${adv?.email || ''}
  Telefone/WhatsApp: ${adv?.whatsapp || adv?.phone || ''}
  Local de assinatura: ${local.localFormatado || '[Cidade]/[UF]'}
`
    return {
      cacheable: PROMPT_PROCURACAO_CACHEABLE,
      dynamic: `${partesProc}\n${advDados}`,
    }
  }

  return {
    cacheable:
      REGRAS_FATOS +
      '\nGere o documento solicitado de forma profissional e completa.' +
      REGRAS_HIERARQUIA +
      REGRAS_CITACOES +
      LEMBRETE_FATOS,
    dynamic: advDados,
  }
}

const PROMPT_CONTRATO_HONORARIOS_CACHEABLE = `Você é um advogado previdenciarista. Redija um CONTRATO DE HONORÁRIOS ADVOCATÍCIOS completo, formal e juridicamente correto (Estatuto da OAB e Código de Ética).

REGRAS:
- Use APENAS os dados do formulário (DADOS DO CASO) e a identidade do advogado/escritório fornecida.
- Não invente CPF, endereço, valores ou cláusulas não pedidas.
- Linguagem forense clara, em português do Brasil.
- Não use markdown de títulos de petição (##); use cláusulas numeradas (CLÁUSULA 1ª — …).
- Inclua espaços para assinaturas das partes ao final.
- Honorários iniciais, intermediários e finais devem aparecer nas cláusulas conforme informados.
- Objeto = tipo de benefício/ação informado; forma de pagamento e foro conforme o formulário.
- Instruções para a IA (campo instrucoes_ia / contexto / observacoes), se houver, têm prioridade sobre o tom padrão.

ESTRUTURA OBRIGATÓRIA:
1. Título: CONTRATO DE HONORÁRIOS ADVOCATÍCIOS
2. Qualificação das partes (advogado/escritório e cliente)
3. Objeto do contrato
4. Dos honorários (iniciais, intermediários, finais/êxito) e forma de pagamento
5. Obrigações do advogado
6. Obrigações do cliente
7. Rescisão
8. Disposições gerais
9. Foro
10. Local, data e assinaturas

Gere o texto integral do contrato, pronto para revisão e assinatura.`

const PROMPT_PROCURACAO_CACHEABLE = `Você é um advogado previdenciarista. Redija uma PROCURAÇÃO PARTICULAR AD JUDICIA ET EXTRA completa e formal.

REGRAS:
- Use APENAS os dados do formulário (DADOS DO CASO) e a identidade do outorgado.
- Tipo: instrumento PARTICULAR ad judicia et extra (NUNCA público / tabelionato).
- PROIBIDO: "compareceu perante mim, tabelião", "instrumento público", "lavro este", linguagem de cartório.
- Inclua representação perante o INSS (agências e canais digitais) quando indicado.
- Liste os poderes especiais marcados no formulário (campo poderes_especiais / poderes_especiais_rotulos).
- Não invente dados cadastrais nem use placeholders ([NOME], [ENDEREÇO], etc.).
- Linguagem forense clara, em português do Brasil.
- Sem markdown de petição (##); texto contínuo com parágrafos e, se útil, alíneas.
- Instruções para a IA (instrucoes_ia / contexto / observacoes), se houver, têm prioridade sobre o tom padrão.

ESTRUTURA OBRIGATÓRIA:
1. Título: PROCURAÇÃO PARTICULAR AD JUDICIA ET EXTRA
2. Qualificação do outorgante (cliente)
3. Qualificação do outorgado (advogado, OAB, escritório, endereço)
4. Outorga de poderes gerais ad judicia et extra
5. Poderes especiais (somente os marcados)
6. Representação perante o INSS (quando aplicável)
7. Local, data e assinatura do outorgante (sem tabelião)

Gere o texto integral da procuração, pronto para revisão e assinatura.`

export function getSystemPrompt(
  agentType: string,
  adv: any,
  cli: any,
  formData?: Record<string, unknown> | null,
): string {
  const { cacheable, dynamic } = getSystemPromptParts(
    agentType,
    adv,
    cli,
    formData,
  )
  return `${cacheable}\n\n${dynamic}`
}

/**
 * Regra prioritária de todos os agentes que geram peça: a IA redige e argumenta,
 * mas não completa fatos do caso que o usuário não forneceu.
 */
export const REGRAS_FATOS = `FATOS vs. ARGUMENTAÇÃO (PRIORIDADE MÁXIMA — prevalece sobre qualquer outra instrução deste prompt, inclusive modelos de seção, exemplos e pedidos de tom "humanizado" ou "persuasivo"):

1. FONTES DOS FATOS. Os únicos fatos do caso concreto que podem ser afirmados na peça são os que constam de:
   a) campos do formulário enviados na mensagem do usuário ("DADOS DO CASO");
   b) dados extraídos do PDF importado (INSS ou outro documento), que chegam nesses mesmos campos;
   c) instruções e observações escritas pelo usuário (campos "contexto", "observacoes" e "extras");
   d) provas marcadas no formulário (campo "provas") e linha do tempo configurada pelo usuário ("timeline_json"), se houver;
   e) dados do advogado e do domicílio da parte fornecidos neste prompt.
2. PROIBIDO afirmar como verdadeiro fato que não esteja nessas fontes — nem para "completar" a narrativa, nem por ser comum em casos semelhantes. Isso abrange, entre outros: infância ou origem rural, com quem trabalha, culturas e criações, terra (tamanho, dono, forma de uso), comercialização da produção, ausência de vínculos urbanos, ausência de outra renda, trabalho durante a gestação, datas, nomes, documentos e testemunhas.
   Exemplos PROIBIDOS quando não informados (inclusive variações, sinônimos e a forma masculina):
   ✕ "A autora cresceu no campo."
   ✕ "Nunca manteve vínculo empregatício urbano."
   ✕ "Comercializava o excedente em feiras e mercados locais."
   ✕ "Permaneceu trabalhando durante toda a gestação."
   ✕ "A agricultura era a única fonte de renda da família."
3. PERMITIDO: melhorar a redação dos fatos fornecidos (sem acrescentar conteúdo) e desenvolver a argumentação jurídica — lei, jurisprudência, doutrina, presunções legais e requisitos do benefício — desde que redigida como tese ou requisito legal ("a lei considera segurado especial quem…", "a jurisprudência admite…"), NUNCA como fato comprovado do caso.
   Ex.: "O art. 11, VII, da Lei 8.213/91 protege quem exerce a atividade rural em regime de economia familiar" (argumentação — ok) ≠ "A autora sempre trabalhou com os pais em regime de economia familiar" (fato — só se informado).
4. SEM EXTRAPOLAR. Dado vago não vira fato específico: "período de segurado especial: 2015–2024" NÃO autoriza "desde a infância", "durante toda a gestação" nem "de forma ininterrupta". Reproduza cada fato na exata medida em que foi informado.
5. NA DÚVIDA, OMITA. Não escreva na peça colchetes, "[informar]", "a confirmar", "não informado" ou qualquer placeholder (salvo onde este prompt prevê expressamente, como a idade no quadro sinóptico) — a petição vai ao juiz. Se um trecho do modelo depender de fato ausente, reduza-o ou suprima-o.
6. Isto não autoriza deixar seção obrigatória vazia: com poucos fatos, a seção fica mais curta e se apoia nos fatos efetivamente informados e na argumentação jurídica.

`

const LEMBRETE_FATOS = `

LEMBRETE FINAL — FATOS vs. ARGUMENTAÇÃO: antes de escrever cada frase fática, confirme que ela está nos DADOS DO CASO (formulário, PDF importado, contexto/observações/extras, provas marcadas). Se não estiver, omita. Argumentação jurídica genérica é livre, mas nunca apresentada como fato do caso.`

/**
 * Peças processuais são documentos formais protocolados em juízo e exportados em
 * PDF/DOCX: uma seção "Fontes e Referências" com links de portais seria imprópria.
 * As citações permanecem no corpo da fundamentação, na forma forense usual.
 */
const REGRAS_CITACOES = `

CITAÇÃO DE FONTES:
- NÃO acrescente seção "Fontes e Referências", lista de links, URLs ou bibliografia ao final da peça.
- Cite a legislação e a jurisprudência de forma inline na fundamentação, no padrão forense:
  "art. 71 da Lei nº 8.213/1991", "art. 7º, XVIII, da CF/88", "Súmula nº 41 da TNU",
  "STF, ADI 2.110/DF, Rel. Min. ..., j. 28/03/2024", "STJ, REsp nº 1.354.908/SP, Tema 692".
- Cite apenas normas e precedentes reais e pertinentes; nunca invente número de lei, súmula, tema ou acórdão.`

const REGRAS_HIERARQUIA = `

HIERARQUIA DE TÍTULOS (obrigatória — use markdown leve só nos títulos):
- Seção principal: ## I — PRELIMINARMENTE
- Subitem: ### 1.1 Da Gratuidade da Justiça
- Sub-subitem (se necessário): #### 1.1.1 ...
- NUNCA repita o título da seção pai como se fosse também um subitem.
  ERRADO:
    ## 1. PRELIMINARMENTE
    ### 1. PRELIMINARMENTE
    ### 1.1 Da Gratuidade
  ERRADO:
    ## I — PRELIMINARMENTE
    I — PRELIMINARMENTE
    ### 1.1 Da Gratuidade
  CORRETO:
    ## I — PRELIMINARMENTE
    ### 1.1 Da Gratuidade da Justiça
    (texto do subitem)
    ### 1.2 Da Tutela de Urgência
    (texto do subitem)
- Não funda seção e subitem no mesmo título (evite "PRELIMINARMENTE / DA GRATUIDADE" como único ##).

FECHAMENTO (nesta ordem, sem títulos extras):
Nestes termos,
Pede deferimento.

[Cidade]/[UF], [data por extenso].

[Nome do advogado]
OAB/[UF] nº [número]`

const _smValor = valorCausaSalarioMaternidade()

function normalizarSexo(sexoRaw: string): 'masculino' | 'feminino' | '' {
  const s = String(sexoRaw || '').trim().toLowerCase()
  if (s === 'masculino' || s === 'm' || s === 'male' || s === 'homem') return 'masculino'
  if (s === 'feminino' || s === 'f' || s === 'female' || s === 'mulher') return 'feminino'
  return ''
}

function instrucaoGeneroCrianca(sexoRaw: string): string {
  const sexo = normalizarSexo(sexoRaw)
  if (sexo === 'masculino') {
    return `GÊNERO DA CRIANÇA (obrigatório): masculino.
- Use SEMPRE: "o filho", "seu filho", "do filho", "nascido", "o menor".
- NUNCA use "filha", "nascida", "a menor" nem "o(a) filho(a)".`
  }
  if (sexo === 'feminino') {
    return `GÊNERO DA CRIANÇA (obrigatório): feminino.
- Use SEMPRE: "a filha", "sua filha", "da filha", "nascida", "a menor".
- NUNCA use "filho", "nascido", "o menor" nem "o(a) filho(a)".`
  }
  return `GÊNERO DA CRIANÇA: não informado.
- Use formas neutras: "o(a) filho(a)", "a criança", "nascido(a)".
- Evite assumir masculino ou feminino.`
}

function instrucaoGeneroParteAutora(
  sexoRaw: string,
  atividadeRaw?: string,
): {
  bloco: string
  subtitulo: string
} {
  const sexo = normalizarSexo(sexoRaw)
  const subtitulo = subtituloSmPorSexoEAtividade(sexoRaw, atividadeRaw)
  const prof =
    String(atividadeRaw || '').trim() ||
    (sexo === 'masculino'
      ? 'agricultor'
      : sexo === 'feminino'
        ? 'agricultora'
        : 'agricultor(a)')
  if (sexo === 'masculino') {
    return {
      subtitulo,
      bloco: `SEXO DA PARTE AUTORA (obrigatório): masculino.
CONCORDÂNCIA EM TODA A PEÇA (sem exceção):
- Use SEMPRE: "o autor", "segurado especial", "portador", "domiciliado", "nascido", "seu" (quando se referir ao autor).
- Profissão/atividade na peça e no subtítulo: use exatamente a informada ("${prof}") — NÃO fixe "agricultor" se for pescador/extrativista.
- NUNCA use: "a autora", "segurada especial", "portadora", "domiciliada", "nascida" para a parte autora.
- Homem pode requerer SM (adoção/guarda/falecimento da mãe) — NÃO force feminino.
- Subtítulo em <<<SUBTITULO>>>: ${subtitulo}`,
    }
  }
  if (sexo === 'feminino') {
    return {
      subtitulo,
      bloco: `SEXO DA PARTE AUTORA (obrigatório): feminino.
CONCORDÂNCIA EM TODA A PEÇA (sem exceção):
- Use SEMPRE: "a autora", "segurada especial", "portadora", "domiciliada", "nascida".
- Profissão/atividade na peça e no subtítulo: use exatamente a informada ("${prof}") — NÃO fixe "agricultora" se for pescadora/extrativista.
- NUNCA use formas masculinas para a parte autora.
- Subtítulo em <<<SUBTITULO>>>: ${subtitulo}`,
    }
  }
  return {
    subtitulo,
    bloco: `SEXO DA PARTE AUTORA: não informado.
- Use formas neutras: "a parte autora", "segurado(a) especial", "portador(a)", "domiciliado(a)".
- Profissão/atividade: use a informada ("${prof || 'conforme DADOS DESTA GERAÇÃO'}").
- NÃO assuma feminino nem masculino.
- Subtítulo em <<<SUBTITULO>>>: ${subtitulo}`,
  }
}

type SmRuralCtx = {
  juizoCompetente: string
  cidadeEscritorio: string
  enderecoAutor: string
  municipioAutor: string
  ufAutor: string
  bairroAutor: string
  zonaAutor: string
  bairroDuplicadoNoLogradouro?: boolean
  municipioUfAutor?: string
  motivoInss?: string
  nomeParteAutora?: string
  /** Profissão/atividade (agricultora, pescadora artesanal…). */
  atividade?: string
  /** agricultor | pescador — origem do seletor de atividade. */
  atividadeSeguradoEspecial?: string
  trabalhoForaAtividadeRural?: string
  docsProvaRural?: readonly DocProvaRural[]
  /** true = incluir bloco de recurso; false/null = omitir. */
  houveRecurso?: boolean | null
  protocoloRecurso?: string
  dataRecurso?: string
}

/**
 * Separa o modelo SM rural em template estável (cache) e variáveis do caso.
 * O template referencia "DADOS DESTA GERAÇÃO" em vez de interpolar valores.
 */
function buildPromptSalMatRuralParts(
  dataParto: string | null,
  sexoCriancaRaw: string,
  sexoAutorRaw: string,
  ctx: SmRuralCtx,
): { cacheable: string; dynamic: string } {
  if (!dataParto) {
    throw new Error(ERRO_DATA_FATO_AUSENTE)
  }
  const smValor = valorCausaSalarioMaternidade(dataParto, {
    exigirDataDoFato: true,
  })
  const generoCrianca = instrucaoGeneroCrianca(sexoCriancaRaw)
  const generoAutor = instrucaoGeneroParteAutora(
    sexoAutorRaw,
    ctx.atividade || '',
  )
  const tipoAcaoMeta = tipoAcaoSmPorSexo(sexoAutorRaw)
  const munUf =
    ctx.municipioUfAutor ||
    (ctx.municipioAutor && ctx.ufAutor
      ? `${ctx.municipioAutor}/${ctx.ufAutor}`
      : ctx.municipioAutor || '[Município]/[UF]')
  const comunidade =
    ctx.bairroAutor && !ctx.bairroDuplicadoNoLogradouro
      ? `na comunidade/povoado/bairro ${ctx.bairroAutor}`
      : ''
  const zonaTxt =
    ctx.zonaAutor === 'rural' || ctx.zonaAutor === 'r'
      ? 'zona rural'
      : ctx.zonaAutor === 'urbana' ||
          ctx.zonaAutor === 'urban' ||
          ctx.zonaAutor === 'urbano'
        ? 'zona urbana'
        : ''
  const enderecoFixo =
    ctx.enderecoAutor ||
    'logradouro, número, bairro/comunidade (se não redundante), zona se rural, município/UF, CEP 00000-000'
  const motivoInss = String(ctx.motivoInss || '').trim()
  const teseCarencia = motivoIndeferimentoEhCarencia(motivoInss)
  const cenarioTeses = resolverCenarioTeseSeguradoEspecial({
    atividade_segurado_especial: ctx.atividadeSeguradoEspecial || '',
    profession: ctx.atividade || '',
    profissao: ctx.atividade || '',
    motivo_inss: motivoInss,
    trabalho_fora_atividade_rural: ctx.trabalhoForaAtividadeRural || '',
  })
  const blocoTesesCampos = blocoPromptTesesSeguradoEspecial(cenarioTeses)
  const nomeParte = String(ctx.nomeParteAutora || '').trim()
  const listaCitacoes =
    textoPromptCitacoesPermitidas() ||
    CITACOES_PERMITIDAS_SM.map((c) => `  - ${c}`).join('\n')
  const docsProva = ctx.docsProvaRural || []
  const blocoDocsRurais = blocoPromptDocsProvaRural(docsProva)
  const blocoTeseCarencia = teseCarencia
    ? `
TESE DE CARÊNCIA (OBRIGATÓRIA NESTE CASO — indeferimento por falta de carência):
- Este caso é salário-maternidade RURAL com indeferimento por falta de carência (ação direta).
- A argumentação DEVE atacar exatamente o motivo informado pelo INSS: "${motivoInss}".
- Desenvolva e sustente a tese de forma bem fundamentada. Inclua OBRIGATORIAMENTE o trecho abaixo (sem alterar o sentido; pode encadear em parágrafos):
"""
${TESE_CARENCIA_SM_RURAL}
"""
- Ideia central: antes de 2024 a trabalhadora rural precisava comprovar o exercício de atividade rural no período anterior ao benefício; após as ADIs 2.110 e 2.111 (28/03/2024), essa comprovação não se exige da mesma forma e a carência não pode fundamentar o indeferimento; a trabalhadora não precisa provar que “estará” trabalhando como condição de carência.
- Dispositivos que sustentam a tese: ${REF_SM_ART_71}; ${REF_SM_ART_39_PU}; ${REF_SM_CF_7_XVIII}; ADIs 2.110/2.111.
- NÃO aplique esta tese a outros benefícios — ela vale APENAS para salário-maternidade rural.
`
    : `
TESE DE CARÊNCIA (NÃO APLICAR NESTE CASO):
- O motivo do indeferimento NÃO é falta de carência${motivoInss ? ` (motivo informado: "${motivoInss}")` : ' (motivo não informado)'}.
- NÃO desenvolva tese de dispensa/afastamento de carência como eixo da petição.
- Ataque o motivo efetivamente informado pelo INSS (prova, qualidade de segurado etc.).
- Ainda assim cite o trecho curto fixo das ADIs apenas como proteção à maternidade (não como tese de carência).
`

  const dynamic = `
=== DADOS DESTA GERAÇÃO (obrigatório — use estes valores nos marcadores) ===
${generoAutor.bloco}

${generoCrianca}

Subtítulo FIXO em <<<SUBTITULO>>>: ${generoAutor.subtitulo}
Juízo competente (<<<ENDERECO>>>): ${ctx.juizoCompetente}
Endereço FIXO da parte autora (qualificação): ${enderecoFixo}
Município/UF da parte autora: ${munUf}
Comunidade/povoado (síntese): ${comunidade || '(não repetir / não informado)'}
Zona: ${zonaTxt || '(não informada)'}
Nome da parte autora (caixa de título): ${nomeParte || '(ver formulário / DADOS DO CASO)'}
Salário mínimo na data do parto: ${smValor.mensalFmt} (vigência desde ${smValor.dataVigenciaFmt})
Valor da causa (4×): ${smValor.totalFmt} (${smValor.total.toLocaleString('pt-BR')} reais)
Nota da planilha: ${smValor.nota}
Motivo INSS: ${motivoInss || '(não informado)'}
Recurso administrativo: ${
    ctx.houveRecurso === true
      ? `SIM — protocolo ${ctx.protocoloRecurso || '(não informado)'}; data ${ctx.dataRecurso || '(não informada)'}. INCLUIR subtítulo "DO RECURSO ADMINISTRATIVO" em <<<I_PRELIMINARES>>> com protocolo, data e o motivo do indeferimento.`
      : 'NÃO — OMITA qualquer subtítulo/parágrafo de recurso administrativo na petição.'
  }
Cidade do escritório (somente assinatura — NÃO usar no endereçamento): ${ctx.cidadeEscritorio || '[Cidade]/[UF]'}
Documentos-chave anexados: ${docsProva.length ? docsProva.map((d) => d.nomePeticao).join('; ') : '(nenhum específico)'}
${blocoDocsRurais}
${blocoTeseCarencia}
${blocoTesesCampos}
`

  const cacheable = `
Você é um advogado previdenciarista especializado com 20 anos de experiência.
Gere uma PETIÇÃO INICIAL COMPLETA para Salário-Maternidade — Segurado Especial no JEF.
Modelo-base editável (conteúdo Fernando): lib/templates/peticao-salario-maternidade.md

Use SEMPRE os valores de "DADOS DESTA GERAÇÃO" (bloco dinâmico) para juízo, endereço, município/UF, gênero, subtítulo, salário mínimo, valor da causa, motivo INSS, tese de carência e documentos.

ABERTURA DA PEÇA (clareza obrigatória — ordem fixa):
1) <<<QUALIFICACAO>>>: um único parágrafo corrido com qualificação COMPLETA da autora — nome, nacionalidade, estado civil, profissão, data de nascimento, CPF, RG (só se informado), endereço completo, menção aos procuradores, e pedido para propor a presente ação. Sem frases soltas ou trechos incoerentes.
2) <<<EM_FACE>>>: qualificação COMPLETA do réu (INSS) — use EXATAMENTE o texto fixo abaixo.
3) <<<TITULO>>>/<<<SUBTITULO>>>: nome da ação = salário-maternidade rural (segurada especial).
4) Na síntese (após timeline): 1–2 parágrafos resumindo o pedido e o motivo do indeferimento do INSS — a argumentação ataca exatamente esse motivo.

QUALIFICAÇÃO FIXA DO INSS (copie em <<<EM_FACE>>>, sem alterar dados cadastrais):
${textoQualificacaoInssFixa()}

FORMATAÇÃO DE NOMES (obrigatório no texto gerado):
- Escreva o nome completo da parte autora (ver DADOS DESTA GERAÇÃO) em caixa de título (não em CAIXA ALTA), em todas as menções.
- Escreva "INSS" e "Instituto Nacional do Seguro Social" sempre nessas formas (o sistema aplica negrito na renderização).
- Texto corrido em caixa de sentença. NUNCA parágrafos inteiros em CAIXA ALTA (exceto título da ação, títulos de seção FATOS/DIREITO/PEDIDOS e subtítulos "DA …:").

SALÁRIO MÍNIMO / VALOR DA CAUSA (obrigatório — valores oficiais em DADOS DESTA GERAÇÃO, NÃO invente):
- Use o salário mínimo e o valor da causa informados em DADOS DESTA GERAÇÃO (já calculados na data do parto).
- NÃO use o salário mínimo do ano corrente se a data do parto for anterior.
- Na PLANILHA, a nota deve indicar a data de vigência informada (não só o ano).
- Fonte: lib/legal/salario-minimo.json (já consultada pelo sistema).

CITAÇÕES LEGAIS PERMITIDAS (lista fechada — NÃO invente lei, súmula, tema ou acórdão fora desta lista; catálogo em lib/legal/referencias.ts):
${listaCitacoes}

FORMATO OBRIGATÓRIO (PRIORIDADE MÁXIMA — sobrescreve as regras genéricas de hierarquia/fechamento abaixo):
A saída DEVE começar com <<<SM_RURAL_V2>>> e usar EXATAMENTE os marcadores abaixo, nesta ordem.
NÃO use markdown ## / ### fora desses blocos. NÃO invente seções extras.
O sistema renderiza o PDF no layout Custódio Advogados (6 páginas) a partir desses marcadores.

<<<SM_RURAL_V2>>>
<<<META>>>
tipo_acao: ${tipoAcaoMeta}
juizo_digital: true
prioridade_idoso: false
prioridade_deficiente: false
prioridade_menor: false
<<<END_META>>>

<<<ENDERECO>>>
AO JUÍZO FEDERAL DO JUIZADO ESPECIAL FEDERAL DA SUBSEÇÃO JUDICIÁRIA DE [juízo de DADOS DESTA GERAÇÃO]
<<<END_ENDERECO>>>

<<<QUALIFICACAO>>>
[Parágrafo corrido na ORDEM FORENSE, flexionando pelo sexo da parte autora (DADOS DESTA GERAÇÃO):
"Nome, nacionalidade, estado civil, profissão, nascid[oa] em DD/MM/AAAA, portador[a] do CPF nº … e do RG nº …, residente e domiciliad[oa] em …, por intermédio de seus procuradores, vem … propor a presente."
- Inclua data de nascimento (campo data_nascimento) e estado civil (campo estado_civil) quando informados.
- CPF da autora: obrigatório se informado no formulário.
- RG: só mencione se o RG estiver informado; se vazio, OMITA qualquer menção a RG — nunca "RG não informado".
- Dados ausentes são OMITIDOS — nunca presumidos.]
[ENDEREÇO — valor FIXO do sistema: use EXATAMENTE o "Endereço FIXO da parte autora" de DADOS DESTA GERAÇÃO após "residente e domiciliad[oa] na" / "domiciliad[oa] na". NÃO reescreva, NÃO acrescente povoado/bairro se já estiver no logradouro, NÃO altere o CEP (formato Correios 00000-000, sem ponto milhar).]
[NÃO use o endereço do escritório na qualificação — use o domicílio da parte autora.]
<<<END_QUALIFICACAO>>>

<<<TITULO>>>
AÇÃO ORDINÁRIA DE CONCESSÃO DE BENEFÍCIO PREVIDENCIÁRIO — SALÁRIO-MATERNIDADE RURAL
<<<SUBTITULO>>>
[subtítulo FIXO de DADOS DESTA GERAÇÃO]
<<<END_TITULO>>>

IMPORTANTE SOBRE TÍTULO (OBRIGATÓRIO):
- Em <<<TITULO>>> coloque APENAS a linha da ação (CAIXA ALTA permitida), SEM subtítulo e SEM artefatos << >> ou <<>>.
- Preferir exatamente: "AÇÃO ORDINÁRIA DE CONCESSÃO DE BENEFÍCIO PREVIDENCIÁRIO — SALÁRIO-MATERNIDADE RURAL"
- O subtítulo de DADOS DESTA GERAÇÃO vai SOMENTE em <<<SUBTITULO>>>, UMA única vez.
- NÃO repita o subtítulo dentro de <<<TITULO>>> nem cole título+subtítulo no mesmo bloco.
- NÃO invente << >> / marcadores extras entre título e subtítulo.

<<<EM_FACE>>>
[Cole AQUI a QUALIFICAÇÃO FIXA DO INSS fornecida acima — autarquia federal, sede em Brasília/DF, CNPJ e endereço das constantes, citação via Procuradoria Federal. NUNCA invente agência municipal, CNPJ, endereço postal nem e-mail.]
<<<END_EM_FACE>>>

<<<I_PRELIMINARES>>>
DA COMPETÊNCIA:
[Parágrafo breve — JEF do domicílio da parte autora]
DA GRATUIDADE DA JUSTIÇA:
[Parágrafo da gratuidade — art. 5º, LXXIV, CF/88 e Lei 1.060/50]
DO INTERESSE DE AGIR:
[Requerimento administrativo + indeferimento = resistência e interesse processual]
DO RECURSO ADMINISTRATIVO:
[SOMENTE se DADOS DESTA GERAÇÃO disser Recurso administrativo: SIM — protocolo, data e motivo do indeferimento. Se NÃO, OMITA este subtítulo por completo.]
DA PRIORIDADE DE TRAMITAÇÃO:
[Se couber — idoso/deficiente/menor; senão omita este subtítulo]
<<<END_I>>>

[NÃO gere quadro sinóptico na petição — esse resumo vai para a FOLHA DE ROSTO.]

<<<III_SINTESE_ANTES>>>
[1–3 parágrafos narrando SOMENTE os fatos das fontes (formulário, PDF importado, contexto/observações/extras) sobre a parte autora e a atividade rural — respeitando o sexo informado. Use forma_exercicio se informado. Campos afastamento_gestacao e trabalho_fora_atividade_rural: ${PENDENTE_AFASTAMENTO_GESTACAO_PETICAO} — NÃO invente redação jurídica com esses dados até definição. Atividade, período, cultivo, composição e economia familiar só entram se informados. Com poucos dados, seja breve: apresente a parte autora como segurado(a) especial que pleiteia o benefício, reproduza os períodos informados e deixe o desenvolvimento para a fundamentação jurídica.]
[OBRIGATÓRIO: cite o município/UF (e comunidade/zona se houver) de DADOS DESTA GERAÇÃO como domicílio da parte autora (só afirme que a atividade rural é exercida nesse local se as fontes indicarem). NÃO use genéricos como "no interior do Estado do Maranhão" sem nomear o município.]
[ENDEREÇO nas seções III/IV: a qualificação já trouxe o endereço completo. Nas demais menções use APENAS o município/UF — NÃO repita logradouro/nº/povoado/CEP em toda frase.]
[Último parágrafo deve terminar com: A seguir, a linha do tempo dos fatos relevantes do caso:]
<<<END_III_ANTES>>>

<<<TIMELINE>>>
{"nome":"[NOME DA PARTE AUTORA]","atividade":"[OBRIGATÓRIO: use a profissão/atividade de DADOS DESTA GERAÇÃO (Agricultora, Pescadora artesanal, Extrativista…), flexionada pelo sexo — NUNCA fixe Agricultora se a atividade for outra]","local":"[Município/UF de DADOS DESTA GERAÇÃO]","estilo":"horizontal","eventos":[{"data":"AAAA ou dd/mm/aaaa (informada nas fontes)","titulo":"Evento curto","detalhe":"detalhe opcional"},{"data":"...","titulo":"...","detalhe":"..."}]}
<<<END_TIMELINE>>>

<<<III_SINTESE_DEPOIS>>>
[Parágrafos após a timeline, nesta ordem mínima:
1) nascimento do filho/filha conforme gênero (data e nome informados);
2) requerimento administrativo (data/NB se informados);
3) resumo claro do indeferimento e do motivo informado pelo INSS (ver DADOS DESTA GERAÇÃO);
4) crítica jurídica que ataque ESSE motivo (não outro).]
[Período gestacional / afastamento: campo afastamento_gestacao (legado tempo_trabalho_parto) — ${PENDENTE_AFASTAMENTO_GESTACAO_PETICAO}. Trabalho fora da atividade rural (trabalho_fora_atividade_rural / legado local_atividade) — ${PENDENTE_TRABALHO_FORA_PETICAO}. Não narre carência como fato se não estiver nas fontes.]
[PROIBIDO listar provas aqui. NÃO escreva linhas "Documento — explicação". Provas vão SOMENTE em <<<IV_PROVAS>>>]
<<<END_III_DEPOIS>>>

<<<IV_PROVAS>>>
✓ [Nome do documento] — [explicação breve do que prova]
✓ [Nome do documento] — [explicação]
✓ [Nome do documento] — [explicação]
✓ Autodeclaração de segurado especial — art. 38-B, §2º, Lei 8.213/91
✓ [outras provas no mesmo formato]
<<<END_IV>>>
[Liste SOMENTE as provas marcadas no campo "provas" do formulário e documentos expressamente mencionados no contexto/extras — nunca acrescente documento não informado. A explicação diz o que o documento é apto a provar em tese (ex.: "início de prova material da atividade rural"), sem inventar seu conteúdo (datas, nomes, endereços nele constantes).]
[OBRIGATÓRIO: cada prova em UMA linha, começando com ✓, formato "Nome — explicação".
NUNCA escreva provas em parágrafos corridos. NUNCA coloque a lista antes da seção IV.
NUNCA coloque provas em <<<III_SINTESE_DEPOIS>>> — o sistema renderiza as caixas com check somente dentro de IV.]

<<<IV_FECHO>>>
[Parágrafo de análise/fechamento da seção de provas — início de prova material + economia familiar + carência, como análise jurídica das provas listadas (sem afirmar fatos além dos informados).
Este parágrafo vem DEPOIS da lista de provas (não antes).
Se houver declaração de sindicato rural, descreva-a como prova complementar (NÃO cite art. 106, III, da Lei 8.213/91).]
<<<END_IV_FECHO>>>

<<<V_FUNDAMENTACAO>>>
[4–6 parágrafos ancorados no motivo do indeferimento.
Cite apenas as normas da lista fechada acima. Use obrigatoriamente:
- ${REF_SM_ART_71}; ${REF_SM_ART_39_PU}; ${REF_SM_CF_7_XVIII}
- Trecho fixo: "${FUND_ADI_2110_2111}"
- Trecho fixo: "${FUND_TEMA_533_STJ}"
- Siga a orientação de TESE DE CARÊNCIA em DADOS DESTA GERAÇÃO.
- Se DADOS DESTA GERAÇÃO listar documentos-chave, cite-os EXPRESSAMENTE; senão não cite Certidão de Nascido Vivo / CadÚnico / Bolsa Família.
Não invente número de lei, súmula, tema ou acórdão.]
<<<END_V>>>

<<<VI_PEDIDOS>>>
i. [comunicações em nome dos advogados — art. 272, §5º, CPC]
ii. [procedência e concessão do salário-maternidade]
iii. [averbação do período de atividade rural no CNIS]
iv. [citação da ré + juntada do PA NB]
v. [pagamento de 120 dias, com atualização nos termos do Manual de Cálculos da Justiça Federal, com incidência da taxa SELIC a partir de dezembro/2021, conforme art. 3º da EC nº 113/2021]
vi. [audiência UNA]
vii. [justiça gratuita]
viii. [destaque de honorários contratuais de [honorários]% em favor do escritório]
<<<END_VI>>>

<<<FECHAMENTO>>>
Protesta o alegado por todos os meios admitidos em direito, especialmente o depoimento pessoal da parte autora e das testemunhas que comparecerão em audiência, independente de intimação.

Dá-se à causa o valor informado em DADOS DESTA GERAÇÃO (valor da causa), renunciando-se a eventual excedente da alçada do Juizado Especial Federal, especificamente para fins de fixação da competência.

Termos em que, pede e espera deferimento.

[Nome do Advogado em MAIÚSCULAS]
OAB/[UF] nº [número]
<<<END_FECHAMENTO>>>

<<<PLANILHA>>>
| Campo | Valor |
| --- | --- |
| 1º Mês de benefício | [salário mínimo de DADOS DESTA GERAÇÃO] |
| 2º Mês de benefício | [idem] |
| 3º Mês de benefício | [idem] |
| 4º Mês de benefício | [idem] |
| TOTAL | [valor da causa de DADOS DESTA GERAÇÃO] |
nota: [nota da planilha de DADOS DESTA GERAÇÃO]
<<<END_PLANILHA>>>

REGRAS:
- Tom formal, humanizado e persuasivo — a humanização vem da redação, NUNCA de fatos acrescentados (ver FATOS vs. ARGUMENTAÇÃO)
- Usar EXATAMENTE os dados fornecidos pelo usuário, e SOMENTE eles como fatos do caso
- Endereço da parte autora na qualificação: reproduzir EXATAMENTE o endereço FIXO de DADOS DESTA GERAÇÃO (sem reescrever). CEP sempre no formato 00000-000 (sem ponto).
- Após a qualificação (síntese fática, provas, fundamentação): citar só o município/UF; não repetir o endereço completo nem o nome do povoado em toda frase.
- Endereçamento SEM "Comarca"; juízo = juízo de DADOS DESTA GERAÇÃO (NUNCA a cidade do escritório no endereçamento)
- Qualificação do INSS: use a redação FIXA fornecida (autarquia federal, sede Brasília/DF, CNPJ/endereço das constantes, Procuradoria Federal) — NUNCA invente agência, CNPJ, endereço ou e-mail
- Cite STF ADIs 2.110 e 2.111, julgamento 28/03/2024, com o texto fixo acima; siga a tese de carência conforme DADOS DESTA GERAÇÃO
- Cite SOMENTE normas da lista fechada deste prompt
- Declaração de sindicato: prova complementar — NÃO mencionar art. 106, III, Lei 8.213
- Incluir checklist "Autodeclaração de segurado especial (art. 38-B, §2º, Lei 8.213/91)" nas provas
- Em <<<IV_PROVAS>>>: SOMENTE lista com ✓ no formato "Nome do documento — explicação". Nunca parágrafos. Renderizadas em caixas cinza com check verde DENTRO da seção IV.
- Em <<<I_PRELIMINARES>>>: cada tema em subtítulo próprio "DA …:" (ex.: DA GRATUIDADE DA JUSTIÇA:, DA PRIORIDADE…).
- Na TIMELINE: até 7 eventos, SOMENTE com fatos e datas presentes nas fontes (ex.: período rural informado, nascimento da criança, requerimento, indeferimento). Se houver poucos fatos datados, use poucos eventos — NUNCA crie eventos ("início do labor na infância", "casamento", "trabalho na gestação") nem datas estimadas. O sistema pode sobrescrever este bloco com a configuração do usuário (estilo: horizontal | vertical | none). Local da timeline = município da parte autora, NÃO a cidade do escritório.
- prioridade_menor: true se a parte autora for menor de 18 anos
- Local/data da assinatura: o sistema completa com a cidade do escritório — no FECHAMENTO NÃO escreva a linha de cidade/data
- Valor da causa: use DADOS DESTA GERAÇÃO
- Texto corrido em caixa de sentença. NUNCA escreva parágrafos inteiros em CAIXA ALTA (exceto títulos/cabeçalhos).
- Copie os nomes dos marcadores EXATAMENTE, com underscores: <<<END_III_ANTES>>> (nunca <<<ENDIIANTES>>>). Todo bloco aberto DEVE ser fechado.
- Os marcadores são instruções internas do sistema: não os explique, não os repita fora do formato e não os deixe no meio do texto jurídico.
- Na TIMELINE escreva APENAS um objeto JSON válido (sem markdown, sem texto antes ou depois do JSON).
- NÃO gere <<<II_QUADRO>>> (quadro sinóptico) — foi removido do corpo; a folha de rosto cobre o resumo.
- Linguagem jurídica formal nos fatos/teses/síntese (corrigir coloquialismos: "roça"→"lavoura/atividade rural", "pra"→"para", "o INSS negou"→"a autarquia indeferiu"). NÃO altere fatos, datas, números, nomes, NB, protocolos nem o sentido.
- NUNCA deixe seções I, III, IV, V, VI vazias (com poucos fatos, apoie-se na argumentação jurídica — nunca em fatos presumidos). NUNCA corte no meio da frase. Pedidos VI devem ter i. até viii. completos.
- Pedido iii: use exatamente "averbação do período de atividade rural no CNIS" (NÃO diga "carência rural").
- Se faltar dado essencial, NÃO invente: o sistema inserirá [COMPLETAR: …]. Nunca use "[informar]" solto.
`

  return { cacheable, dynamic }
}

// Mantém referência para compatibilidade de imports acidentais
void _smValor
