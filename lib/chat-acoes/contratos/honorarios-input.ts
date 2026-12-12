import 'server-only'

/**
 * Monta HonorariosFormState a partir dos slots do chat.
 */

import {
  basesIniciais,
  honorariosFormInicial,
  validarHonorariosForm,
  type BasePercentualId,
  type FormaPagamentoFixo,
  type HonorariosFormState,
  type TipoHonorarioNovo,
} from '@/lib/contratos/honorarios-form'
import { UFS_BRASIL } from '@/lib/contratos/oab-tabelas'

export type InputHonorariosChat = {
  tipo_honorario?: string | null
  /** Percentual sobre o retroativo. */
  percentual_retroativo?: string | null
  percentual_proveito?: string | null
  meses_proveito?: string | null
  percentual_danos_astreintes?: string | null
  valor_fixo?: string | null
  forma_pagamento?: string | null
  qtd_parcelas?: string | null
  valor_entrada?: string | null
  valor_minimo?: string | null
  majoracao_recurso?: boolean | null
  majoracao_modo?: 'valor_fixo' | 'porcentagem' | string | null
  majoracao_valor?: string | null
  majoracao_fase?: string | null
  prazo_meses?: string | null
  sem_prazo_estimado?: boolean | null
  oab_uf?: string | null
  oab_item?: string | null
  descricao_servico?: string | null
  modelo_pessoal_id?: string | null
  usar_modelo_pessoal?: boolean | null
}

function normalizarTipoHonorario(raw: string | null | undefined): TipoHonorarioNovo {
  const t = String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
  if (t === 'fixo' || t.includes('fixo')) return 'fixo'
  if (
    t === 'misto' ||
    t === 'mesclado' ||
    t.includes('misto') ||
    t.includes('mesclado')
  ) {
    return 'mesclado'
  }
  // êxito / percentual / ad exitum
  return 'percentual'
}

function normalizarFormaPagamento(
  raw: string | null | undefined,
): FormaPagamentoFixo {
  const t = String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (t.includes('entrada')) return 'entrada_parcelas'
  if (t.includes('parcela')) return 'parcelas'
  return 'a_vista'
}

export function honorariosDeInputChat(
  input: InputHonorariosChat,
  oabUfFallback = '',
): HonorariosFormState {
  const tipo = normalizarTipoHonorario(input.tipo_honorario)
  const base = honorariosFormInicial(
    (input.oab_uf || oabUfFallback || '').toUpperCase(),
  )
  const bases = basesIniciais()

  const setBase = (
    id: BasePercentualId,
    pct: string | null | undefined,
    meses?: string | null,
  ) => {
    const b = bases.find((x) => x.id === id)
    if (!b) return
    const p = String(pct || '').trim()
    if (p) {
      b.ativo = true
      b.percentual = p
      if (id === 'proveito_economico') {
        b.mesesBeneficio = String(meses || '').trim()
      }
    } else if (tipo === 'percentual' || tipo === 'mesclado') {
      // mantém padrão (retroativo ativo vazio) até validação
    }
  }

  setBase('retroativo', input.percentual_retroativo)
  setBase('proveito_economico', input.percentual_proveito, input.meses_proveito)
  setBase('danos_morais_astreintes', input.percentual_danos_astreintes)

  // Se só veio um "percentual" genérico no campo retroativo, ok.
  // Se tipo percentual e nenhuma base com valor, deixa retroativo ativo para a IA perguntar.

  const uf = String(input.oab_uf || oabUfFallback || '')
    .toUpperCase()
    .trim()

  return {
    ...base,
    tipoHonorario: tipo,
    valorFixo: String(input.valor_fixo || '').trim(),
    formaPagamento: normalizarFormaPagamento(input.forma_pagamento),
    qtdParcelas: String(input.qtd_parcelas || base.qtdParcelas).trim(),
    valorEntrada: String(input.valor_entrada || '').trim(),
    bases,
    valorMinimo: String(input.valor_minimo || '').trim(),
    recurso: {
      ativo: Boolean(input.majoracao_recurso),
      modo:
        input.majoracao_modo === 'valor_fixo' ? 'valor_fixo' : 'porcentagem',
      valor: String(input.majoracao_valor || '').trim(),
      fase:
        input.majoracao_fase === 'recurso_inominado' ||
        input.majoracao_fase === 'instancias_superiores'
          ? input.majoracao_fase
          : 'apelacao_trf',
    },
    prazoMeses: String(input.prazo_meses || base.prazoMeses).trim(),
    semPrazoEstimado: Boolean(input.sem_prazo_estimado),
    oabUfTabela: uf,
    oabItemAplicado: String(input.oab_item || '').trim(),
    usarModeloPessoal: Boolean(input.usar_modelo_pessoal || input.modelo_pessoal_id),
    modeloPessoalId: String(input.modelo_pessoal_id || '').trim(),
    descricaoServico: String(input.descricao_servico || '').trim(),
  }
}

export function slotsFaltandoHonorarios(h: HonorariosFormState): string[] {
  const erros = validarHonorariosForm(h)
  return erros.map((e) => e.mensagem)
}

export function ufOabValida(uf: string | null | undefined): boolean {
  const u = String(uf || '')
    .toUpperCase()
    .trim()
  return (UFS_BRASIL as readonly string[]).includes(u)
}
