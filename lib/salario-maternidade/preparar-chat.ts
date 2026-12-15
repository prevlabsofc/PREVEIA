/**
 * Preparacao/validacao Salario-Maternidade no chat.
 * Parada unica; «Gerar» preenche sim/nao ausentes e gera com campos vazios
 * (COMPLETAR na peca via motor existente).
 */

import { isAgenteSalarioMaternidade } from '@/lib/agentes/catalogo'
import {
  CHAVE_FORM_POSICAO_FOLHA,
  POSICAO_FOLHA_PADRAO,
  normalizarPosicaoFolha,
} from '@/lib/folha-rosto/posicao'
import { posicaoDoTextoChat } from '@/lib/folha-rosto/preferencia'
import {
  formSmTemErros,
  validarFormularioSm,
} from '@/lib/validar-form-peticao'
import {
  labelCampoFormularioSm,
  opcoesCampoFormularioSm,
} from '@/lib/salario-maternidade/schema-chat'
import {
  CAMPO_ATIVIDADE_SEGURADO_ESPECIAL,
  deduzirAtividadeDeTexto,
  labelAtividadeSegurado,
  lerAtividadeSeguradoEspecial,
  normalizarFormAtividadeSeguradoEspecial,
  rotuloBotaoAtividade,
} from '@/lib/agentes/atividade-segurado-especial'

export type FaltanteSm = {
  campo: string
  label: string
  opcoes?: string[]
}

export type InputPrepararSmChat = {
  form_data?: Record<string, string | number | boolean | null> | null
  rascunho?: Record<string, string | number | boolean | null> | null
  mensagem?: string | null
  cliente_id?: string | null
  cliente_nome?: string | null
  agente?: string | null
  fatos?: string | null
}

function asStrMap(
  raw: Record<string, string | number | boolean | null> | null | undefined,
): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw) return out
  for (const [k, v] of Object.entries(raw)) {
    if (v == null) continue
    const s = String(v).trim()
    if (s) out[k] = s
  }
  return out
}

function mesclarSm(input: InputPrepararSmChat): Record<string, string> {
  const base = {
    ...asStrMap(input.rascunho),
    ...asStrMap(input.form_data),
  }
  if (input.cliente_nome && !base.nome) {
    base.nome = String(input.cliente_nome).trim()
  }
  if (input.agente && !base.agente) {
    base.agente = String(input.agente).trim()
  }
  if (input.fatos && !base.fatos) {
    base.fatos = String(input.fatos).trim()
  }
  // Chip "Atividade do segurado especial: Agricultor(a)" → campo canônico
  const msg = String(input.mensagem || '')
  const chipAtiv = msg.match(
    /atividade(?:\s+do\s+segurado\s+especial)?\s*[:\-]\s*(.+)/i,
  )
  if (chipAtiv?.[1] && !base[CAMPO_ATIVIDADE_SEGURADO_ESPECIAL]) {
    const ded = deduzirAtividadeDeTexto(chipAtiv[1])
    if (ded) {
      base[CAMPO_ATIVIDADE_SEGURADO_ESPECIAL] = ded
      const label = labelAtividadeSegurado(ded, base.sexo_parte_autora)
      if (label) {
        base.profession = label
        base.profissao = label
        base.atividade = label
      }
    }
  }
  const posMsg = posicaoDoTextoChat(msg)
  if (posMsg) base[CHAVE_FORM_POSICAO_FOLHA] = posMsg
  else if (base[CHAVE_FORM_POSICAO_FOLHA]) {
    base[CHAVE_FORM_POSICAO_FOLHA] = normalizarPosicaoFolha(
      base[CHAVE_FORM_POSICAO_FOLHA],
    )
  }
  return base
}

function resolverAgente(form: Record<string, string>, agente?: string | null): string {
  const raw = String(agente || form.agente || 'salario-maternidade-rural').trim()
  if (isAgenteSalarioMaternidade(raw)) return raw
  if (/rural/i.test(raw)) return 'salario-maternidade-rural'
  if (/\bci\b/i.test(raw)) return 'salario-maternidade-ci'
  if (/facultativ/i.test(raw)) return 'salario-maternidade-facultativa'
  if (/clt/i.test(raw)) return 'salario-maternidade-clt'
  return 'salario-maternidade-rural'
}

function faltanteDe(campo: string): FaltanteSm {
  const opcoes = opcoesCampoFormularioSm(campo)
  const label = labelCampoFormularioSm(campo)
  return opcoes.length ? { campo, label, opcoes } : { campo, label }
}

export type PreparacaoSmChat =
  | {
      status: 'parada'
      mensagem: string
      faltantes: FaltanteSm[]
      rascunho: Record<string, string>
      agentType: string
      perguntarFolha: boolean
    }
  | {
      status: 'pronto'
      form: Record<string, string>
      agentType: string
    }

export function prepararGeracaoSalarioMaternidadeChat(
  input: InputPrepararSmChat,
  opts?: { pedidoGerar?: boolean },
): PreparacaoSmChat {
  let merged = mesclarSm(input)
  const agentType = resolverAgente(merged, input.agente)
  merged.agente = agentType
  const rural = agentType === 'salario-maternidade-rural'
  if (rural) {
    // Deduz atividade do texto colado / fatos antes de validar.
    const deduzida =
      lerAtividadeSeguradoEspecial(merged) ||
      deduzirAtividadeDeTexto(
        [merged.fatos, input.fatos, input.mensagem, merged.profissao]
          .filter(Boolean)
          .join(' '),
      )
    if (deduzida && !merged[CAMPO_ATIVIDADE_SEGURADO_ESPECIAL]) {
      merged[CAMPO_ATIVIDADE_SEGURADO_ESPECIAL] = deduzida
      const label = labelAtividadeSegurado(
        deduzida,
        merged.sexo_parte_autora,
      )
      if (label && !merged.profissao) {
        merged.profession = label
        merged.profissao = label
        merged.atividade = label
      }
    }
    merged = normalizarFormAtividadeSeguradoEspecial(merged, agentType)
  }
  const erros = validarFormularioSm(merged, { rural, agentType })
  const faltantes: FaltanteSm[] = Object.keys(erros)
    .filter((k) => erros[k as keyof typeof erros])
    .map((campo) => faltanteDe(campo))

  // Sem atividade deduzível: perguntar com chips Agricultor(a) / Pescador(a).
  if (
    rural &&
    !lerAtividadeSeguradoEspecial(merged) &&
    !faltantes.some((f) => f.campo === CAMPO_ATIVIDADE_SEGURADO_ESPECIAL)
  ) {
    faltantes.unshift({
      campo: CAMPO_ATIVIDADE_SEGURADO_ESPECIAL,
      label: 'Atividade do segurado especial',
      opcoes: [
        rotuloBotaoAtividade('agricultor'),
        rotuloBotaoAtividade('pescador'),
      ],
    })
    // Evita pedir profissão em paralelo — a atividade preenche a profissão.
    const idxProf = faltantes.findIndex((f) => f.campo === 'profissao')
    if (idxProf >= 0) faltantes.splice(idxProf, 1)
  }

  if (faltantes.length === 0) {
    if (!merged[CHAVE_FORM_POSICAO_FOLHA]) {
      merged[CHAVE_FORM_POSICAO_FOLHA] = POSICAO_FOLHA_PADRAO
    }
    return { status: 'pronto', form: merged, agentType }
  }

  if (opts?.pedidoGerar) {
    // Gera com o que tiver — vazios viram COMPLETAR no motor da peca.
    if (!merged[CHAVE_FORM_POSICAO_FOLHA]) {
      merged[CHAVE_FORM_POSICAO_FOLHA] = POSICAO_FOLHA_PADRAO
    }
    return { status: 'pronto', form: merged, agentType }
  }

  const linhas = faltantes.map((f) => {
    const op =
      f.opcoes && f.opcoes.length ? ` — opcoes: ${f.opcoes.join('; ')}` : ''
    return `• ${f.label}${op}`
  })
  return {
    status: 'parada',
    mensagem:
      `**Faltam (obrigatorios):**\n${linhas.join('\n')}\n\n` +
      'Responda com esses dados e eu gero — ou diga **Gerar** para gerar com [COMPLETAR].',
    faltantes,
    rascunho: merged,
    agentType,
    perguntarFolha: !String(merged[CHAVE_FORM_POSICAO_FOLHA] || '').trim(),
  }
}
