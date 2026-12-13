/**
 * Casos-padrão de regressão (~30 slots).
 * Apenas REG-SM-001..003 têm entrada/esperado de exemplo —
 * marcados "a validar pelo Fernando". Não inventar respostas jurídicas.
 */

import type { CasoRegressao } from '@/lib/admin/regressao'

const EXEMPLOS: CasoRegressao[] = [
  {
    codigo: 'REG-SM-001',
    titulo: 'SM rural — indeferimento por carência (exemplo)',
    agent_type: 'salario-maternidade-rural',
    entrada: {
      nome: 'Maria Teste Anonimizada',
      sexo_parte_autora: 'feminino',
      cpf: '529.982.247-25',
      data_nascimento: '15/03/1995',
      data_parto: '10/01/2025',
      data_nascimento_crianca: '10/01/2025',
      municipio: 'São Luís',
      uf: 'MA',
      nb: '000.000.000-0',
      motivo_inss: 'Falta de período de carência',
      data_requerimento: '20/02/2025',
      data_indeferimento: '15/03/2025',
      profissao: 'agricultora',
      periodo_segurado: 'Desde os 12 anos de idade na agricultura familiar',
      provas: [
        'Certidão de Nascido Vivo — profissão AGRICULTORA',
        'CadÚnico rural',
        'Bolsa Família rural',
      ],
    },
    esperado: {
      teses: ['tese_carencia_sm_rural', 'segurada_especial'],
      base_legal: [
        'art. 71 da Lei nº 8.213/1991',
        'STF, ADIs 2.110 e 2.111',
        'art. 39, parágrafo único, da Lei nº 8.213/1991',
      ],
      pedidos: [
        'concessão do salário-maternidade',
        'justiça gratuita',
        'audiência',
      ],
      numeros: { meses_beneficio: 4, nb: '000.000.000-0' },
    },
    validado_por_fernando: false,
    ativo: true,
    ordem: 1,
    notas:
      'A VALIDAR PELO FERNANDO — exemplo estrutural; conferir teses/base legal/números.',
  },
  {
    codigo: 'REG-SM-002',
    titulo: 'SM rural — insuficiência de prova material (exemplo)',
    agent_type: 'salario-maternidade-rural',
    entrada: {
      nome: 'Ana Teste Anonimizada',
      sexo_parte_autora: 'feminino',
      cpf: '390.533.447-05',
      data_nascimento: '22/08/1998',
      data_parto: '15/06/2023',
      data_nascimento_crianca: '15/06/2023',
      municipio: 'Codó',
      uf: 'MA',
      nb: '111.111.111-1',
      motivo_inss: 'Insuficiência de prova material de atividade rural',
      data_requerimento: '01/07/2023',
      data_indeferimento: '20/07/2023',
      profissao: 'trabalhadora rural',
      periodo_segurado: 'Desde os 14 anos em regime de economia familiar',
      provas: ['CadÚnico com endereço rural', 'Declaração de sindicato rural'],
    },
    esperado: {
      teses: ['prova_material_testemunhal', 'segurada_especial'],
      base_legal: ['STJ, Tema 533', 'art. 71 da Lei nº 8.213/1991'],
      pedidos: [
        'concessão do salário-maternidade',
        'produção de prova testemunhal',
      ],
      numeros: { meses_beneficio: 4, nb: '111.111.111-1' },
    },
    validado_por_fernando: false,
    ativo: true,
    ordem: 2,
    notas:
      'A VALIDAR PELO FERNANDO — exemplo estrutural; NÃO inventar respostas jurídicas.',
  },
  {
    codigo: 'REG-SM-003',
    titulo: 'SM rural — qualidade de segurado especial (exemplo)',
    agent_type: 'salario-maternidade-rural',
    entrada: {
      nome: 'Francisca Teste Anonimizada',
      sexo_parte_autora: 'feminino',
      cpf: '153.509.460-56',
      data_nascimento: '05/11/1992',
      data_parto: '01/03/2024',
      data_nascimento_crianca: '01/03/2024',
      municipio: 'Bacabal',
      uf: 'MA',
      nb: '222.222.222-2',
      motivo_inss: 'Ausência de qualidade de segurado especial',
      data_requerimento: '15/03/2024',
      data_indeferimento: '10/04/2024',
      profissao: 'agricultora',
      periodo_segurado: 'Desde os 12 anos na roça com a família',
      provas: ['Fotos de atividade agrícola', 'Testemunhas disponíveis'],
    },
    esperado: {
      teses: ['segurada_especial', 'economia_familiar'],
      base_legal: [
        'art. 39, parágrafo único, da Lei nº 8.213/1991',
        'art. 38-B, § 2º, da Lei nº 8.213/1991',
      ],
      pedidos: [
        'concessão do salário-maternidade',
        'averbação de atividade rural',
      ],
      numeros: { meses_beneficio: 4, nb: '222.222.222-2' },
    },
    validado_por_fernando: false,
    ativo: true,
    ordem: 3,
    notas:
      'A VALIDAR PELO FERNANDO — exemplo estrutural; preencher/ajustar esperado após revisão.',
  },
]

function slotsVazios(): CasoRegressao[] {
  const out: CasoRegressao[] = []
  for (let n = 4; n <= 30; n++) {
    const codigo = `REG-SM-${String(n).padStart(3, '0')}`
    out.push({
      codigo,
      titulo: `SM rural — caso padrão ${String(n).padStart(3, '0')} (slot)`,
      agent_type: 'salario-maternidade-rural',
      entrada: {},
      esperado: { teses: [], base_legal: [], pedidos: [], numeros: {} },
      validado_por_fernando: false,
      ativo: false,
      ordem: n,
      notas:
        'Slot vazio — preencher entrada + esperado e marcar validado_por_fernando após revisão do Fernando.',
    })
  }
  return out
}

/** Fonte local (fallback se a tabela ainda não existir no Supabase). */
export const CASOS_REGRESSAO_LOCAL: CasoRegressao[] = [
  ...EXEMPLOS,
  ...slotsVazios(),
]

export function casosRegressaoProntosParaRodar(
  casos: CasoRegressao[],
): CasoRegressao[] {
  return casos.filter((c) => {
    if (!c.ativo) return false
    const nome = String(c.entrada.nome || c.entrada.nome_completo || '').trim()
    if (!nome) return false
    const e = c.esperado
    const temEsperado =
      (e.teses?.length || 0) +
        (e.base_legal?.length || 0) +
        (e.pedidos?.length || 0) +
        Object.keys(e.numeros || {}).length >
      0
    return temEsperado
  })
}
