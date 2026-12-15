export interface ModeloPeticao {
  id: string
  label: string
  descricao: string
  agentes: string[]
}

/**
 * Modelos prontos de contexto (não-rurais / não-SE).
 * Cenários SM rural e peças de segurado especial NÃO usam mais este seletor:
 * atividade Agricultor/Pescador + motivo_inss + trabalho_fora → teses
 * (ver `lib/agentes/atividade-segurado-especial.ts`).
 */
export const MODELOS_PETICAO: ModeloPeticao[] = [
  {
    id: 'sm-ci',
    label: '💼 Autônoma/MEI — contribuições em dia',
    agentes: ['salario-maternidade-ci'],
    descricao: 'A autora é contribuinte individual com recolhimentos regulares ao INSS. O benefício foi indeferido por suposta ausência de carência. Possui CNIS com contribuições em dia e cumpriu os 10 meses do art. 71-B da Lei 8.213/91.',
  },
  {
    id: 'auxilio-doenca',
    label: '🏥 Auxílio-Doença — indeferido ou cessado',
    agentes: ['auxilio-incapacidade'],
    descricao: 'O segurado está incapacitado por doença comprovada. INSS indeferiu na perícia. Possui carência cumprida e documentação médica robusta.',
  },
  {
    id: 'bpc-idoso',
    label: '👴 BPC/LOAS — Idoso (65+ anos)',
    agentes: ['bpc-idoso'],
    descricao: 'Requerente com 65+ anos, renda per capita inferior a 1/4 SM. INSS indeferiu. Comprova hipossuficiência via declaração familiar e extratos.',
  },
  {
    id: 'bpc-deficiente',
    label: '♿ BPC/LOAS — Pessoa com Deficiência',
    agentes: ['bpc-deficiencia'],
    descricao: 'Requerente com deficiência comprovada por laudos. Renda per capita inferior a 1/4 SM. INSS indeferiu na perícia médica e avaliação social.',
  },
  {
    id: 'revisao-teto',
    label: '💰 Revisão — benefício abaixo do correto',
    agentes: ['revisao-beneficio'],
    descricao: 'Segurado recebe benefício com RMI abaixo do correto. Há erro no cálculo: períodos não considerados ou salários subestimados. Solicita revisão com diferenças.',
  },
]

export function getModelosByAgente(agentType: string): ModeloPeticao[] {
  return MODELOS_PETICAO.filter(m => m.agentes.includes(agentType))
}