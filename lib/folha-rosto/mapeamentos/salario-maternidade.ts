/**
 * Mapeamento form SM rural → entrada genérica da folha de rosto.
 */

import type { EntradaFolhaRostoGenerica } from '@/lib/folha-rosto/tipos'
import { valorCausaSalarioMaternidade } from '@/lib/salario-minimo'
import {
  lerDataRecursoSm,
  lerProtocoloRecursoSm,
  resolverHouveRecursoSm,
} from '@/lib/agentes/sm-rural-campos'

function s(form: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const v = form[k]
    if (v != null && String(v).trim()) return String(v).trim()
  }
  return ''
}

function boolSimNao(v: string): boolean | null {
  const t = v
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
  if (!t) return null
  if (/^(sim|s|true|1|yes)$/.test(t)) return true
  if (/^(nao|n|false|0|no)$/.test(t)) return false
  return null
}

export function entradaFolhaSalarioMaternidade(opts: {
  form: Record<string, unknown>
  escritorio: EntradaFolhaRostoGenerica['escritorio']
  extras?: EntradaFolhaRostoGenerica['extras']
}): EntradaFolhaRostoGenerica {
  const f = opts.form
  const mun = s(f, 'autor_municipio', 'municipio', 'cidade')
  const uf = s(f, 'autor_uf', 'uf', 'estado').toUpperCase()
  const endereco =
    s(f, 'endereco', 'endereco_completo') ||
    [
      s(f, 'autor_logradouro', 'logradouro'),
      s(f, 'autor_numero', 'numero'),
      s(f, 'autor_bairro', 'bairro'),
      mun && uf ? `${mun}/${uf}` : mun || uf,
      s(f, 'autor_cep', 'cep'),
    ]
      .filter(Boolean)
      .join(', ')

  const dataParto = s(f, 'data_nascimento_crianca', 'data_parto')
  const vc = valorCausaSalarioMaternidade(dataParto || null)

  const houveRecurso =
    resolverHouveRecursoSm(f) ??
    boolSimNao(s(f, 'houve_recurso', 'houveRecurso'))

  return {
    tipo: 'salario-maternidade',
    dados: {
      nome: s(f, 'nome', 'nome_completo', 'name'),
      nascimento: s(f, 'data_nascimento', 'nascimento'),
      cpf: s(f, 'cpf'),
      enderecoCompleto: endereco,
      subsecaoJudiciariaUf:
        s(f, 'subsecao_judiciaria', 'subsecao') ||
        (mun && uf ? `${mun}/${uf}` : ''),
      sexo: s(f, 'sexo_parte_autora', 'sexo') || null,
      nascidoA: null,
      protocolo: s(f, 'nb', 'protocolo', 'numero_beneficio'),
      der: s(f, 'data_requerimento', 'der'),
      houveRecurso,
      numeroRecurso: lerProtocoloRecursoSm(f) || s(f, 'numero_recurso'),
      dataRecurso: lerDataRecursoSm(f) || s(f, 'data_recurso'),
      dataIndeferimento: s(f, 'data_indeferimento'),
      dataDecisaoRecursal: s(f, 'data_decisao_recursal'),
      valorCausaFmt: vc.totalFmt,
      parcelasFmt: '4 parcelas',
      percentualHonorariosContratuais: (() => {
        const p = s(f, 'honorarios', 'percentual_honorarios')
        const n = Number(String(p).replace(',', '.'))
        return Number.isFinite(n) && n > 0 ? n : null
      })(),
      dibPretendida: dataParto || s(f, 'dib'),
      especieBeneficio: 'Salário-maternidade — segurada especial rural',
      dataParto,
    },
    escritorio: opts.escritorio,
    extras: {
      // O formulário SM não pede estes campos da folha; sem padrão a folha sai com [COMPLETAR].
      perfilEscolaridade: s(f, 'perfil_escolaridade') || 'Não informado',
      sinteseIndeferimentos:
        s(f, 'motivo_indeferimento', 'motivo_inss', 'sintese_indeferimento') ||
        undefined,
      poderesProcuracao:
        s(f, 'poderes_procuracao') || 'Poderes da cláusula ad judicia',
      provas: opts.extras?.provas,
      temRequerimentoAdministrativo: true,
      ...opts.extras,
    },
  }
}
