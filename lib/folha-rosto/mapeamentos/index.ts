/**
 * Mapeamentos por tipo de peça → EntradaFolhaRostoGenerica.
 */

import { entradaGenericaSeguroDefeso } from '@/lib/folha-rosto/adaptador-seguro-defeso'
import { entradaFolhaSalarioMaternidade } from '@/lib/folha-rosto/mapeamentos/salario-maternidade'
import { normalizarTipoFolha } from '@/lib/folha-rosto/config-por-tipo'
import type {
  EntradaFolhaRostoGenerica,
  EscritorioFolhaRosto,
  ExtrasFolhaRosto,
  TipoFolhaRosto,
} from '@/lib/folha-rosto/tipos'
import type { EntradaFolhaRosto } from '@/lib/seguro-defeso/folha-rosto-valores'

export { entradaFolhaSalarioMaternidade }
export { extrairEntradaFolhaDoTexto } from '@/lib/folha-rosto/mapeamentos/extrair-do-texto'

function s(form: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const v = form[k]
    if (v != null && String(v).trim()) return String(v).trim()
  }
  return ''
}

/** Fallback genérico para aposentadoria/BPC/auxílio. */
function entradaFolhaGenerica(
  tipo: TipoFolhaRosto,
  form: Record<string, unknown>,
  escritorio: EscritorioFolhaRosto,
  extras?: ExtrasFolhaRosto,
): EntradaFolhaRostoGenerica {
  const mun = s(form, 'autor_municipio', 'municipio', 'cidade')
  const uf = s(form, 'autor_uf', 'uf', 'estado').toUpperCase()
  return {
    tipo,
    dados: {
      nome: s(form, 'nome', 'nome_completo', 'name'),
      nascimento: s(form, 'data_nascimento', 'nascimento'),
      cpf: s(form, 'cpf'),
      enderecoCompleto:
        s(form, 'endereco', 'endereco_completo') ||
        [s(form, 'autor_logradouro'), mun, uf].filter(Boolean).join(', '),
      subsecaoJudiciariaUf:
        s(form, 'subsecao_judiciaria', 'subsecao') ||
        (mun && uf ? `${mun}/${uf}` : ''),
      sexo: s(form, 'sexo_parte_autora', 'sexo') || null,
      protocolo: s(form, 'nb', 'protocolo'),
      der: s(form, 'data_requerimento', 'der'),
      dataIndeferimento: s(form, 'data_indeferimento'),
      dibPretendida: s(form, 'dib', 'dib_pretendida'),
      especieBeneficio: s(form, 'especie', 'especie_beneficio'),
      valorCausaFmt: s(form, 'valor_causa'),
    },
    escritorio,
    extras: {
      perfilEscolaridade: s(form, 'perfil_escolaridade'),
      sinteseIndeferimentos: s(form, 'motivo_indeferimento', 'motivo_inss'),
      poderesProcuracao: s(form, 'poderes_procuracao'),
      temRequerimentoAdministrativo: true,
      ...extras,
    },
  }
}

export function mapearEntradaFolhaRosto(opts: {
  agentKey: string
  form: Record<string, unknown>
  escritorio: EscritorioFolhaRosto
  extras?: ExtrasFolhaRosto
  /** Quando já há entrada SD tipada. */
  entradaSd?: EntradaFolhaRosto
}): EntradaFolhaRostoGenerica {
  const tipo = normalizarTipoFolha(opts.agentKey)
  if (tipo === 'seguro-defeso' && opts.entradaSd) {
    return entradaGenericaSeguroDefeso(opts.entradaSd)
  }
  if (tipo === 'salario-maternidade') {
    return entradaFolhaSalarioMaternidade({
      form: opts.form,
      escritorio: opts.escritorio,
      extras: opts.extras,
    })
  }
  return entradaFolhaGenerica(tipo, opts.form, opts.escritorio, opts.extras)
}
