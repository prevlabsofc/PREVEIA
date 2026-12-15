/**
 * Lista "Só o que falta" do formulário SM rural:
 * obrigatórios vazios, trechos [colchetes], opcionais recolhidos.
 */

import {
  CAMPO_AFASTAMENTO_GESTACAO,
  CAMPO_FORMA_TRABALHO,
  CAMPO_HISTORICO_FATOS,
  CAMPO_INSTRUCOES_PETICAO,
  CAMPO_MOTIVO_INDEFERIMENTO,
  CAMPO_OBSERVACOES_CLIENTE,
  CAMPO_PERIODO_ATIVIDADE_RURAL,
  CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL,
  LABEL_AFASTAMENTO_GESTACAO,
  LABEL_FORMA_TRABALHO,
  LABEL_HISTORICO_FATOS,
  LABEL_INSTRUCOES_PETICAO,
  LABEL_MOTIVO_INDEFERIMENTO,
  LABEL_OBSERVACOES_CLIENTE,
  LABEL_PERIODO_ATIVIDADE_RURAL,
  LABEL_TRABALHO_FORA_ATIVIDADE_RURAL,
  lerAfastamentoGestacao,
  lerPeriodoAtividadeRural,
  lerTrabalhoForaAtividadeRural,
  temColchetesPendentes,
  valorEhSugestaoIntacta,
} from '@/lib/agentes/sm-rural-campos'
import { formSmTemErros, validarFormularioSm } from '@/lib/validar-form-peticao'

export type ItemPendenciaSm = {
  campo: string
  label: string
  tipo: 'obrigatorio' | 'colchete' | 'opcional'
}

const OPCIONAIS: { campo: string; label: string; ler?: (f: Record<string, string>) => string }[] =
  [
    { campo: CAMPO_FORMA_TRABALHO, label: LABEL_FORMA_TRABALHO },
    { campo: CAMPO_HISTORICO_FATOS, label: LABEL_HISTORICO_FATOS },
    { campo: CAMPO_INSTRUCOES_PETICAO, label: LABEL_INSTRUCOES_PETICAO },
    { campo: CAMPO_OBSERVACOES_CLIENTE, label: LABEL_OBSERVACOES_CLIENTE },
    { campo: 'cpf_crianca', label: 'CPF da criança' },
    { campo: 'sexo_crianca', label: 'Sexo da criança' },
    { campo: 'nb', label: 'NB (número do benefício)' },
    { campo: 'autor_cep', label: 'CEP' },
    { campo: 'protocolo_recurso', label: 'Protocolo do recurso' },
    { campo: 'data_recurso', label: 'Data do recurso' },
  ]

const ESCRITA_COLCHETE: {
  campo: string
  label: string
  ler: (f: Record<string, string>) => string
}[] = [
  {
    campo: CAMPO_PERIODO_ATIVIDADE_RURAL,
    label: LABEL_PERIODO_ATIVIDADE_RURAL,
    ler: (f) => lerPeriodoAtividadeRural(f),
  },
  {
    campo: CAMPO_AFASTAMENTO_GESTACAO,
    label: LABEL_AFASTAMENTO_GESTACAO,
    ler: (f) => lerAfastamentoGestacao(f),
  },
  {
    campo: CAMPO_FORMA_TRABALHO,
    label: LABEL_FORMA_TRABALHO,
    ler: (f) => String(f[CAMPO_FORMA_TRABALHO] || ''),
  },
  {
    campo: CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL,
    label: LABEL_TRABALHO_FORA_ATIVIDADE_RURAL,
    ler: (f) => lerTrabalhoForaAtividadeRural(f),
  },
  {
    campo: CAMPO_MOTIVO_INDEFERIMENTO,
    label: LABEL_MOTIVO_INDEFERIMENTO,
    ler: (f) => String(f[CAMPO_MOTIVO_INDEFERIMENTO] || ''),
  },
  {
    campo: CAMPO_HISTORICO_FATOS,
    label: LABEL_HISTORICO_FATOS,
    ler: (f) => String(f[CAMPO_HISTORICO_FATOS] || f.contexto || ''),
  },
  {
    campo: CAMPO_INSTRUCOES_PETICAO,
    label: LABEL_INSTRUCOES_PETICAO,
    ler: (f) => String(f[CAMPO_INSTRUCOES_PETICAO] || ''),
  },
  {
    campo: CAMPO_OBSERVACOES_CLIENTE,
    label: LABEL_OBSERVACOES_CLIENTE,
    ler: (f) => String(f[CAMPO_OBSERVACOES_CLIENTE] || ''),
  },
]

const LABEL_ERRO: Record<string, string> = {
  nome: 'Nome completo',
  cpf: 'CPF',
  data_nascimento: 'Data de nascimento',
  estado_civil: 'Estado civil',
  sexo_parte_autora: 'Sexo da parte autora',
  profissao: 'Profissão / tipo de atividade',
  autor_logradouro: 'Logradouro',
  autor_municipio: 'Município',
  autor_uf: 'UF',
  subsecao_judiciaria: 'Subseção judiciária',
  periodo_segurado: LABEL_PERIODO_ATIVIDADE_RURAL,
  afastamento_gestacao: LABEL_AFASTAMENTO_GESTACAO,
  trabalho_fora_atividade_rural: LABEL_TRABALHO_FORA_ATIVIDADE_RURAL,
  nome_crianca: 'Nome da criança',
  data_nascimento_crianca: 'Data de nascimento da criança',
  data_requerimento: 'Data do requerimento',
  data_indeferimento: 'Data do indeferimento',
  motivo_inss: LABEL_MOTIVO_INDEFERIMENTO,
  nb: 'NB (número do benefício)',
  cpf_crianca: 'CPF da criança',
}

export function listarPendenciasSmRural(
  form: Record<string, string>,
  opts?: { contexto?: string; observacoesCliente?: string },
): {
  obrigatorios: ItemPendenciaSm[]
  colchetes: ItemPendenciaSm[]
  opcionais: ItemPendenciaSm[]
  tudoPreenchido: boolean
} {
  const merged: Record<string, string> = {
    ...form,
    ...(opts?.contexto != null ? { contexto: opts.contexto } : {}),
    ...(opts?.observacoesCliente != null
      ? { observacoes_cliente: opts.observacoesCliente }
      : {}),
  }

  const erros = validarFormularioSm(merged, {
    rural: true,
    agentType: 'salario-maternidade-rural',
  })
  const obrigatorios: ItemPendenciaSm[] = []
  if (formSmTemErros(erros)) {
    for (const [campo, msg] of Object.entries(erros)) {
      if (!msg) continue
      obrigatorios.push({
        campo,
        label: LABEL_ERRO[campo] || campo,
        tipo: 'obrigatorio',
      })
    }
  }

  const colchetes: ItemPendenciaSm[] = []
  for (const c of ESCRITA_COLCHETE) {
    const valor = c.ler(merged)
    // Sugestão intacta com colchetes conta; editada com colchetes também
    if (temColchetesPendentes(valor)) {
      // Evita duplicar se já está em obrigatórios
      if (obrigatorios.some((o) => o.campo === c.campo)) continue
      colchetes.push({ campo: c.campo, label: c.label, tipo: 'colchete' })
    } else if (
      valorEhSugestaoIntacta(merged, c.campo, valor) &&
      temColchetesPendentes(valor)
    ) {
      colchetes.push({ campo: c.campo, label: c.label, tipo: 'colchete' })
    }
  }

  const opcionais: ItemPendenciaSm[] = []
  for (const o of OPCIONAIS) {
    const v = String(merged[o.campo] || '').trim()
    if (!v) {
      if (obrigatorios.some((x) => x.campo === o.campo)) continue
      if (colchetes.some((x) => x.campo === o.campo)) continue
      opcionais.push({ campo: o.campo, label: o.label, tipo: 'opcional' })
    }
  }

  return {
    obrigatorios,
    colchetes,
    opcionais,
    tudoPreenchido:
      obrigatorios.length === 0 &&
      colchetes.length === 0 &&
      opcionais.length === 0,
  }
}
