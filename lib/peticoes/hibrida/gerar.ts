/**
 * Geração híbrida SM rural: blocos fixos + IA só em fatos/argumentação/ajustes pedidos.
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_PETICAO } from '@/lib/ia/modelos'
import { blocoCacheavel, headersCacheEstendido } from '@/lib/ia/cache'
import {
  montarPeticaoHibrida,
  RESUMO_BLOCOS_FIXOS_PARA_IA,
  type BlocosIaHibrida,
} from '@/lib/peticoes/hibrida/blocos-sm-rural'
import type { GeracaoTiming } from '@/lib/gerar-documento-claude'
import { valorCausaSalarioMaternidade } from '@/lib/salario-minimo'
import {
  lerDataRecursoSm,
  lerProtocoloRecursoSm,
  resolverHouveRecursoSm,
} from '@/lib/agentes/sm-rural-campos'
import { resolverEnderecamentoJuizo } from '@/lib/jurisdicao/enderecamento-juizo'
import { formatarMunicipioUfAutor } from '@/lib/formatar-endereco'
import {
  montarQualificacaoAberturaSm,
  subtituloSmPorSexoEAtividade,
} from '@/lib/peticao-sm-rural'
import { textoQualificacaoInssFixa } from '@/lib/peticoes/inss'

const SYSTEM_HIBRIDA = `Você redige PARTES de uma petição de salário-maternidade rural (segurada especial).
${RESUMO_BLOCOS_FIXOS_PARA_IA}

Responda APENAS com JSON válido (sem markdown):
{
  "sinteseFatos": "texto completo da seção de fatos/quadro fático",
  "argumentacao": "argumentação aplicada aos fatos (sem repetir fundamentação genérica já fixa)",
  "ajustesPedidos": "complementos aos pedidos padrão (NB, datas, valor da causa, etc.)",
  "ajustesBlocosFixos": [{"bloco":"nome","texto":"...","motivo":"por que o caso foge do padrão"}]
}
ajustesBlocosFixos é opcional — só se o caso exigir complementar bloco fixo.`

function parseIa(raw: string): BlocosIaHibrida {
  const limpo = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  try {
    const obj = JSON.parse(limpo) as Partial<BlocosIaHibrida>
    return {
      sinteseFatos: String(obj.sinteseFatos || '').trim() || '(fatos não gerados)',
      argumentacao: String(obj.argumentacao || '').trim() || '(argumentação não gerada)',
      ajustesPedidos: String(obj.ajustesPedidos || '').trim(),
      ajustesBlocosFixos: Array.isArray(obj.ajustesBlocosFixos)
        ? obj.ajustesBlocosFixos.map((a) => ({
            bloco: String(a.bloco || ''),
            texto: String(a.texto || ''),
            motivo: String(a.motivo || ''),
          }))
        : undefined,
    }
  } catch {
    return {
      sinteseFatos: limpo.slice(0, 8000) || '(fatos)',
      argumentacao: '',
      ajustesPedidos: '',
    }
  }
}

export async function gerarPeticaoHibridaSmRural(
  anthropic: Anthropic,
  vars: Record<string, string>,
  formDataJson: string,
  onDelta?: (text: string) => void,
): Promise<{ text: string; timing: GeracaoTiming; ia: BlocosIaHibrida }> {
  const t0 = Date.now()
  const stream = anthropic.messages.stream(
    {
      model: MODELO_PETICAO,
      max_tokens: 8000,
      system: [blocoCacheavel(SYSTEM_HIBRIDA)],
      messages: [
        {
          role: 'user',
          content: `DADOS DO CASO:\n${formDataJson}\n\nVARIÁVEIS JÁ PREENCHIDAS NOS BLOCOS FIXOS:\n${JSON.stringify(vars)}\n\nGere o JSON das partes IA agora.`,
        },
      ],
    },
    { headers: headersCacheEstendido() },
  )

  let raw = ''
  stream.on('text', (d: string) => {
    raw += d
  })
  const final = await stream.finalMessage()
  if (!raw && Array.isArray(final.content)) {
    raw = final.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('')
  }

  const ia = parseIa(raw)
  let formParsed: Record<string, unknown> = {}
  try {
    const rawForm = JSON.parse(formDataJson) as unknown
    if (rawForm && typeof rawForm === 'object' && !Array.isArray(rawForm)) {
      formParsed = rawForm as Record<string, unknown>
    }
  } catch {
    formParsed = {}
  }
  // Bloco de recurso só entra se houve_recurso=sim (ou protocolo/data preenchidos).
  const houveRecurso = resolverHouveRecursoSm(formParsed)
  const provasRaw = formParsed.provas
  const provas = Array.isArray(provasRaw)
    ? provasRaw.map((p) => String(p || '').trim()).filter(Boolean)
    : String(provasRaw || '')
        .split(/[,;\n]/)
        .map((p) => p.trim())
        .filter(Boolean)
  const text = montarPeticaoHibrida({
    vars,
    ia,
    flags: { houveRecurso },
    provas,
  })
  // Emite o texto montado de uma vez (preview)
  onDelta?.(text)

  const usage = final.usage as {
    input_tokens?: number
    output_tokens?: number
    cache_creation_input_tokens?: number
    cache_read_input_tokens?: number
  }

  return {
    text,
    ia,
    timing: {
      ttftMs: null,
      totalIaMs: Date.now() - t0,
      inputTokens: usage?.input_tokens ?? 0,
      outputTokens: usage?.output_tokens ?? 0,
      cacheCreationTokens: usage?.cache_creation_input_tokens ?? 0,
      cacheReadTokens: usage?.cache_read_input_tokens ?? 0,
      continuacoes: 0,
    },
  }
}

export function varsHibridaDeForm(
  form: Record<string, unknown>,
  adv: Record<string, unknown> | null,
): Record<string, string> {
  const s = (...keys: string[]) => {
    for (const k of keys) {
      const v = form[k]
      if (v != null && String(v).trim()) return String(v).trim()
    }
    return ''
  }
  const hoje = new Date().toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const cidade = String(adv?.cidade || adv?.city || '')
  const uf = String(adv?.oab_uf || adv?.estado || '')
  const sexo = s('sexo_parte_autora', 'sexo').toLowerCase()
  const fem = !sexo || sexo.startsWith('f') || sexo.includes('femin')
  const dataParto = s('data_nascimento_crianca', 'data_parto')
  const vc = valorCausaSalarioMaternidade(dataParto || null)
  const munAutor = s('autor_municipio', 'municipio', 'cidade')
  const ufAutor = s('autor_uf', 'uf', 'estado')
  const subJud = s('subsecao_judiciaria', 'subsecao')
  const profissao = s('profissao', 'profession', 'atividade')
  const formRec = form as Record<string, string>
  const municipioUf = formatarMunicipioUfAutor(formRec)
  const enderecoJuizo = resolverEnderecamentoJuizo(
    munAutor,
    ufAutor,
    subJud,
  ).texto
  const qualificacaoAbertura = montarQualificacaoAberturaSm({
    nome: s('nome', 'nome_completo', 'name'),
    nacionalidade: s('nacionalidade'),
    estadoCivil: s('estado_civil', 'estadoCivil'),
    profissao,
    dataNascimento: s('data_nascimento', 'nascimento'),
    cpf: s('cpf'),
    rg: s('rg'),
    municipioUf,
    cep: s('autor_cep', 'cep'),
    sexoParteAutora: s('sexo_parte_autora', 'sexo'),
    formEndereco: formRec,
  })
  return {
    subsecao: subJud || `${munAutor}/${ufAutor}`,
    endereco_juizo: enderecoJuizo,
    qualificacao_abertura: qualificacaoAbertura,
    em_face_inss: textoQualificacaoInssFixa(
      String(adv?.endereco_citacao_inss || ''),
    ),
    nome_autor: s('nome', 'nome_completo', 'name'),
    nacionalidade: s('nacionalidade') || (fem ? 'brasileira' : 'brasileiro'),
    estado_civil: s('estado_civil', 'estadoCivil'),
    profissao: profissao || (fem ? 'trabalhadora rural' : 'trabalhador rural'),
    cpf: s('cpf'),
    endereco_completo:
      s('endereco', 'endereco_completo') ||
      `${s('autor_logradouro', 'logradouro')}, ${munAutor}/${ufAutor}`,
    endereco_escritorio: String(adv?.endereco || adv?.office_address || ''),
    local_data: `${cidade && uf ? `${cidade}/${uf}` : uf || '[Local]'}, ${hoje}`,
    nome_advogado: String(adv?.name || ''),
    oab_uf: String(adv?.oab_uf || ''),
    oab_numero: String(adv?.oab_number || ''),
    portador_a: fem ? 'portadora' : 'portador',
    genero_a: fem ? 'a' : 'o',
    subtitulo: subtituloSmPorSexoEAtividade(
      s('sexo_parte_autora', 'sexo'),
      profissao,
    ),
    nb: s('nb', 'protocolo', 'numero_beneficio'),
    der: s('data_requerimento', 'der'),
    data_indeferimento: s('data_indeferimento'),
    motivo_inss: s('motivo_inss', 'motivo_indeferimento', 'motivo'),
    // Canônico: protocolo_recurso; legado: numero_recurso
    numero_recurso: lerProtocoloRecursoSm(form) || s('numero_recurso'),
    data_recurso: lerDataRecursoSm(form) || s('data_recurso'),
    data_decisao_recursal: s('data_decisao_recursal'),
    honorarios: s('honorarios', 'percentual_honorarios') || '30',
    valor_causa: vc.totalFmt,
  }
}
