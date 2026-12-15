import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import { validarFormularioSeguroDefeso } from '@/lib/seguro-defeso/validar'
import { listarPendenciasSmRural } from '@/lib/agentes/sm-rural-pendencias'
import { formSmTemErros, validarFormularioSm } from '@/lib/validar-form-peticao'
import type { DadosRascunhoPeca } from '@/lib/rascunhos-peca/tipos'

export function contarCamposFaltandoPeca(
  tipoPeca: string,
  dados: DadosRascunhoPeca,
): number {
  const fd = dados.formData
  if (tipoPeca === 'salario-maternidade-rural') {
    const { obrigatorios } = listarPendenciasSmRural(fd, {
      contexto: dados.contexto,
      observacoesCliente: dados.observacoesCliente,
    })
    return obrigatorios.length
  }
  if (tipoPeca === AGENT_SEGURO_DEFESO) {
    return Object.keys(validarFormularioSeguroDefeso(fd)).length
  }
  if (tipoPeca.includes('salario-maternidade')) {
    const erros = validarFormularioSm(fd, {
      rural: false,
      agentType: tipoPeca,
    })
    return formSmTemErros(erros) ? Object.keys(erros).length : 0
  }
  let n = 0
  if (!String(fd.nome || '').trim()) n += 1
  return n
}