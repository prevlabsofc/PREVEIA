/**
 * Geração SM rural: Pescadora (Parintins/AM → Manaus) e Agricultora (Santarém/PA).
 * Não imprime dados do formulário. Uso: npx tsx scripts/test-sm-rural-gerar.ts
 */
import fs from 'fs'
import Anthropic from '@anthropic-ai/sdk'
import { getSystemPromptParts } from '../lib/agents'
import {
  montarSystemComCache,
  gerarPeticaoSmRural,
} from '../lib/gerar-documento-claude'
import {
  canonicalizarMarcadoresSm,
  montarOptsPosProcessarSmRural,
  posProcessarPeticaoSmRural,
} from '../lib/peticao-sm-rural'
import { persistirFolhaNaGeracao } from '../lib/folha-rosto/persistir-na-geracao'
import {
  validarFormularioSm,
  formSmTemErros,
} from '../lib/validar-form-peticao'
import { buscarSubsecao } from '../lib/jurisdicao/subsecoes'
import { normalizarFormAtividadeSeguradoEspecial } from '../lib/agentes/atividade-segurado-especial'

function loadEnv(p: string) {
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 1) continue
    const k = trimmed.slice(0, eq).trim()
    let v = trimmed.slice(eq + 1).trim()
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1)
    }
    process.env[k] = v
  }
}

loadEnv('.env.local')

let falhas = 0
function assert(cond: unknown, msg: string): void {
  if (!cond) {
    falhas += 1
    console.error('✗', msg)
  } else {
    console.log('✓', msg)
  }
}

function formBase(opts: {
  municipio: string
  uf: string
  atividade: 'pescador' | 'agricultor'
  profissao: string
}): Record<string, string> {
  const sub = buscarSubsecao(opts.municipio, opts.uf) || ''
  const form: Record<string, string> = {
    nome: 'Maria Teste',
    cpf: '529.982.247-25',
    rg: '1234567',
    nacionalidade: 'brasileira',
    estado_civil: 'solteira',
    sexo_parte_autora: 'feminino',
    data_nascimento: '01/01/1990',
    profissao: opts.profissao,
    profession: opts.profissao,
    atividade_segurado_especial: opts.atividade,
    autor_logradouro: 'Comunidade Sao Jose, s/n',
    autor_bairro: 'Zona Rural',
    autor_municipio: opts.municipio,
    autor_uf: opts.uf,
    autor_cep: opts.uf === 'AM' ? '69151-000' : '68005-000',
    autor_zona: 'rural',
    subsecao_judiciaria: sub,
    periodo_segurado: 'Desde 2012 ate atualmente',
    afastamento_gestacao: 'Nao se afastou; manteve a atividade ate o parto',
    trabalho_fora_atividade_rural: 'Nao trabalhou fora da atividade rural',
    forma_exercicio: 'Regime de economia familiar, sem empregados',
    nome_crianca: 'Ana Teste',
    data_nascimento_crianca: '10/01/2025',
    data_requerimento: '01/02/2025',
    data_indeferimento: '15/02/2025',
    nb: '1234567890',
    motivo_inss: 'Falta de prova da qualidade de segurada especial',
    motivo_indeferimento: 'Falta de prova da qualidade de segurada especial',
    houve_recurso: 'nao',
    honorarios: '30',
    contexto:
      opts.atividade === 'pescador'
        ? 'Exerce pesca artesanal em regime familiar desde 2012.'
        : 'Exerce agricultura familiar em regime de economia familiar desde 2012.',
    provas: 'CNIS',
  }
  return normalizarFormAtividadeSeguradoEspecial(
    form,
    'salario-maternidade-rural',
  )
}

async function cenario(
  nome: string,
  form: Record<string, string>,
  subsecaoEsperada: string,
) {
  console.log('CENARIO', nome)
  assert(
    (form.subsecao_judiciaria || '').includes(subsecaoEsperada),
    `${nome}: subseção ${subsecaoEsperada}`,
  )
  const erros = validarFormularioSm(form, {
    rural: true,
    agentType: 'salario-maternidade-rural',
  })
  assert(!formSmTemErros(erros), `${nome}: formulário válido`)

  const folha = persistirFolhaNaGeracao({
    agentKey: 'salario-maternidade-rural',
    form,
    escritorio: {
      nome: 'Escritorio Teste',
      advogados: [{ nome: 'Advogada Teste', oab: `${form.autor_uf} 12345` }],
      endereco: 'Rua 1',
      telefones: '92',
      email: 'a@b.com',
      faltantes: [],
    },
  })
  const folhaTxt = JSON.stringify(folha.formPatch)
  assert(folha.buffer.length > 0, `${nome}: folha de rosto gerada`)
  assert(!folhaTxt.includes('[COMPLETAR'), `${nome}: folha sem [COMPLETAR`)
  assert(folha.pendencias.length === 0, `${nome}: folha sem pendências`)

  const key = process.env.ANTHROPIC_API_KEY
  if (!key) {
    assert(false, `${nome}: ANTHROPIC_API_KEY ausente`)
    return
  }
  const parts = getSystemPromptParts(
    'salario-maternidade-rural',
    {
      name: 'Advogada Teste',
      oab_number: '12345',
      oab_uf: form.autor_uf,
    },
    null,
    form,
  )
  const system = montarSystemComCache(parts)
  const anthropic = new Anthropic({ apiKey: key })
  const formJson = `DADOS DO CASO:\n${JSON.stringify({
    ...form,
    provas: ['CNIS', 'Autodeclaracao'],
  })}`
  const result = await gerarPeticaoSmRural(anthropic, system, formJson)
  const texto = posProcessarPeticaoSmRural(
    canonicalizarMarcadoresSm(result.text),
    montarOptsPosProcessarSmRural(form, {
      provasFormulario: ['CNIS', 'Autodeclaracao'],
    }),
  )
  assert(texto.includes('<<<SM_RURAL_V2>>>'), `${nome}: petição gerada`)
  assert(!texto.includes('[COMPLETAR'), `${nome}: petição sem [COMPLETAR`)
}

async function main() {
  await cenario(
    'pescadora-parintins',
    formBase({
      municipio: 'Parintins',
      uf: 'AM',
      atividade: 'pescador',
      profissao: 'Pescadora artesanal',
    }),
    'Manaus',
  )
  await cenario(
    'agricultora-santarem',
    formBase({
      municipio: 'Santarém',
      uf: 'PA',
      atividade: 'agricultor',
      profissao: 'Agricultora',
    }),
    'Santarém',
  )
  if (falhas) {
    console.error(`Falhas: ${falhas}`)
    process.exit(1)
  }
  console.log('OK geração SM rural')
}

void main()
