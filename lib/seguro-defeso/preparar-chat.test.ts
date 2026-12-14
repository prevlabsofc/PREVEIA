/**
 * Testes do fluxo chat Seguro-Defeso (parada única + Gerar).
 * Uso: npx tsx lib/seguro-defeso/preparar-chat.test.ts
 */

import {
  avisoDadosTesteSeguroDefeso,
  META_PARADA_OBRIGATORIOS_SD,
  META_PARADA_UNICA_SD,
} from '@/lib/seguro-defeso/normalizar-campos-chat'
import { prepararGeracaoSeguroDefesoChat } from '@/lib/seguro-defeso/preparar-chat'
import {
  ACOES_GERACAO_SEM_CONFIRMAR_CARTAO,
  geracaoPeticaoPulaConfirmacao,
  mensagemPedeGerarAgora,
} from '@/lib/ia/pedido-gerar'

let falhas = 0
function caso(nome: string, fn: () => void) {
  try {
    fn()
    console.log(`✓ ${nome}`)
  } catch (e) {
    falhas += 1
    console.error(`✗ ${nome}`)
    console.error(e instanceof Error ? e.message : e)
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

function formCompleto(
  patch: Record<string, string> = {},
): Record<string, string> {
  return {
    nome: 'Maria da Silva',
    nacionalidade: 'brasileiro(a)',
    estado_civil: 'solteira',
    profissao: 'pescadora artesanal',
    nascimento: '01/01/1980',
    rg: '1234567',
    cpf: '529.982.247-25',
    endereco_completo: 'Rua A, 1, Centro, Cidade/PA',
    subsecao_judiciaria: 'Santarém/PA',
    protocolo: '123456789',
    der: '10/01/2025',
    houve_recurso: 'nao',
    data_indeferimento: '15/02/2025',
    data_extrato_portal: '20/02/2025',
    periodos_beneficios_anteriores: 'não houve',
    anos_domicilio_eleitoral: '2010',
    anos_colonia: '2010',
    anos_cei: '2010',
    anos_rgp: '2010',
    colonia: 'Z-1',
    data_certificado_mpa: '01/03/2020',
    data_cadunico: '01/04/2020',
    data_cei: '01/05/2010',
    data_rgp: '01/06/2010',
    numero_rgp: '123456789',
    municipio_comunidade: 'Santarém/PA',
    data_domicilio_eleitoral: '01/07/2010',
    variante_33: 'A',
    variante_34: 'A',
    percentual_honorarios: '30',
    entrevista_integral: 'P: nome?\nR: Maria',
    teses_individualizadas: 'Tese 1 revisada.',
    sintese_respostas_favoraveis: 'Respostas favoráveis resumidas.',
    tem_notificacao_orcamentaria: 'nao',
    perfil_escolaridade: 'ensino fundamental incompleto',
    poderes_procuracao: 'com cláusula ad judicia et extra',
    ...patch,
  }
}

console.log('=== Seguro-Defeso chat — parada única / Gerar ===\n')

caso('geração pula cartão Confirmar ação', () => {
  assert(geracaoPeticaoPulaConfirmacao('gerar_peticao_seguro_defeso'), 'SD')
  assert(geracaoPeticaoPulaConfirmacao('gerar_peticao'), 'gerar_peticao')
  assert(!geracaoPeticaoPulaConfirmacao('excluir_cliente'), 'excluir')
  assert(
    ACOES_GERACAO_SEM_CONFIRMAR_CARTAO.has('gerar_peticao_seguro_defeso'),
    'set',
  )
})

caso('mensagemPedeGerarAgora reconhece equivalentes', () => {
  assert(mensagemPedeGerarAgora('Gerar'), 'Gerar')
  assert(mensagemPedeGerarAgora('pode gerar'), 'pode gerar')
  assert(mensagemPedeGerarAgora('não tenho mais nada'), 'não tenho')
  assert(mensagemPedeGerarAgora('sim'), 'sim')
  assert(!mensagemPedeGerarAgora('DER 10/01/2025'), 'dados não é Gerar')
})

caso('tudo completo → pronto direto', () => {
  const prep = prepararGeracaoSeguroDefesoChat({ form_data: formCompleto() })
  assert(prep.status === 'pronto', `esperado pronto, veio ${prep.status}`)
})

caso('falta obrigatório → parada com blocos + Responda', () => {
  const prep = prepararGeracaoSeguroDefesoChat({
    form_data: formCompleto({ der: '', tem_notificacao_orcamentaria: '' }),
  })
  assert(prep.status === 'parada', `esperado parada, veio ${prep.status}`)
  if (prep.status !== 'parada') return
  assert(prep.faltantes.some((f) => f.campo === 'der'), 'DER na lista')
  assert(prep.mensagem.includes('Faltam (obrigatórios)'), 'bloco faltam')
  assert(prep.mensagem.includes('Vou assumir como Não'), 'bloco assumir')
  assert(
    prep.mensagem.includes('Responda com esses dados'),
    'pede Responda com esses dados',
  )
  assert(prep.rascunho[META_PARADA_UNICA_SD] === '1', 'meta parada')
})

caso('só sim/não ausente → parada pedindo Gerar', () => {
  const base = formCompleto()
  delete (base as { tem_notificacao_orcamentaria?: string })
    .tem_notificacao_orcamentaria
  delete (base as { houve_recurso?: string }).houve_recurso
  const prep = prepararGeracaoSeguroDefesoChat({ form_data: base })
  assert(prep.status === 'parada', `esperado parada, veio ${prep.status}`)
  if (prep.status !== 'parada') return
  assert(prep.faltantes.length === 0, 'sem obrigatórios')
  assert(prep.assumirNao.length >= 1, 'lista assumir')
  assert(/notifica|recurso/i.test(prep.assumirNao.join(' ')), 'rótulos')
})

caso('Gerar com só sim/não ausente → pronto + assume Não', () => {
  const base = formCompleto()
  delete (base as { tem_notificacao_orcamentaria?: string })
    .tem_notificacao_orcamentaria
  const prep = prepararGeracaoSeguroDefesoChat(
    { form_data: base },
    { pedidoGerar: true },
  )
  assert(prep.status === 'pronto', `esperado pronto, veio ${prep.status}`)
  if (prep.status !== 'pronto') return
  assert(prep.form.tem_notificacao_orcamentaria === 'nao', 'default nao')
  assert(prep.assumidos.some((a) => /notifica/i.test(a)), 'assumido')
})

caso('completar obrigatórios após parada → gera sem novo Gerar', () => {
  const semDer = formCompleto({ der: '', tem_notificacao_orcamentaria: '' })
  const parada = prepararGeracaoSeguroDefesoChat({ form_data: semDer })
  assert(parada.status === 'parada', 'parada inicial')
  if (parada.status !== 'parada') return
  const completo = prepararGeracaoSeguroDefesoChat({
    rascunho: parada.rascunho,
    form_data: { der: '10/01/2025' },
  })
  assert(completo.status === 'pronto', 'após DER deve gerar')
  if (completo.status === 'pronto') {
    assert(completo.form.tem_notificacao_orcamentaria === 'nao', 'assumiu nao')
  }
})

caso('Gerar ainda sem obrigatório → bloqueio', () => {
  const prep = prepararGeracaoSeguroDefesoChat(
    { form_data: formCompleto({ der: '' }) },
    { pedidoGerar: true },
  )
  assert(prep.status === 'bloqueio_obrigatorios', `veio ${prep.status}`)
  if (prep.status !== 'bloqueio_obrigatorios') return
  assert(prep.mensagem.includes('não dá para gerar'), 'aviso bloqueio')
  assert(prep.faltantes.some((f) => f.campo === 'der'), 'DER')
  assert(prep.rascunho[META_PARADA_OBRIGATORIOS_SD]?.includes('der'), 'meta')
})

caso('RGP zeros: avisa sem bloquear', () => {
  const prep = prepararGeracaoSeguroDefesoChat({
    form_data: formCompleto({ numero_rgp: '000000000' }),
  })
  assert(prep.status === 'pronto', 'RGP zeros não bloqueia')
  const aviso = avisoDadosTesteSeguroDefeso(
    prep.status === 'pronto' ? prep.form : {},
  )
  assert(aviso && /RGP/i.test(aviso), 'aviso menciona RGP')
})

if (falhas) {
  console.error(`\n${falhas} falha(s)`)
  process.exit(1)
}
console.log('\nTodos ok.')
