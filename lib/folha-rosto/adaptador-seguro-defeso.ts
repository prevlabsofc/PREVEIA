/**
 * Adapta EntradaFolhaRosto (Seguro-Defeso) → entrada genérica.
 */

import type { EntradaFolhaRostoGenerica } from '@/lib/folha-rosto/tipos'
import { calcularValorCausaDefeso } from '@/lib/seguro-defeso/valor-causa'
import type { EntradaFolhaRosto } from '@/lib/seguro-defeso/folha-rosto-valores'

export function entradaGenericaSeguroDefeso(
  entrada: EntradaFolhaRosto,
): EntradaFolhaRostoGenerica {
  const d = entrada.dados
  const vc = calcularValorCausaDefeso({ valorJaRecebido: d.valorJaRecebido })

  return {
    tipo: 'seguro-defeso',
    dados: {
      nome: d.nome,
      nascimento: d.nascimento,
      cpf: d.cpf,
      enderecoCompleto: d.enderecoCompleto,
      subsecaoJudiciariaUf: d.subsecaoJudiciariaUf,
      sexo: null,
      nascidoA: d.nascidoA,
      protocolo: d.protocolo,
      der: d.der,
      houveRecurso: d.houveRecurso,
      numeroRecurso: d.numeroRecurso,
      dataRecurso: d.dataRecurso,
      dataIndeferimento: d.dataIndeferimento,
      dataDecisaoRecursal: d.dataDecisaoRecursal,
      valorCausaFmt: vc.saldoFmt,
      parcelasFmt: `${vc.parcelas} parcelas`,
      percentualHonorariosContratuais: d.percentualHonorariosContratuais,
      anosRgp: d.anosRgp,
      periodosBeneficiosAnteriores: d.periodosBeneficiosAnteriores,
    },
    escritorio: entrada.escritorio,
    extras: entrada.extras,
  }
}