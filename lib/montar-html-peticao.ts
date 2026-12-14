/**
 * Ponto único de montagem do HTML de petição.
 * Encaminha Salário-Maternidade Segurada Especial ao template Custódio.
 * Marcadores <<<TAG>>> nunca vazam: ou são parseados no template SM,
 * ou são removidos antes do gerador genérico.
 */

import {
  type DadosAdvogadoPeticao,
  type EstiloPeticao,
  montarHtmlPeticao as montarHtmlPeticaoGenerico,
} from '@/lib/peticao-export'
import {
  AGENT_SM_RURAL,
  isSmRuralStructured,
  montarHtmlSmRural,
  stripMarcadoresSm,
} from '@/lib/peticao-sm-rural'
import {
  AGENT_SEGURO_DEFESO,
  isSeguroDefesoStructured,
  montarHtmlSeguroDefeso,
} from '@/lib/peticao-seguro-defeso'

export function montarHtmlPeticao(opts: {
  text: string
  adv: DadosAdvogadoPeticao
  estilo: EstiloPeticao
  corPeticao?: string
  comMargens?: boolean
  agentType?: string | null
  /** Sexo da parte autora — flexiona subtítulo e atividade da timeline. */
  sexoParteAutora?: string | null
  /** Nome da cliente — negrito no texto corrido da petição SM. */
  nomeCliente?: string | null
  /**
   * Preview durante streaming: força o template genérico (marcadores SM
   * removidos) para não alternar genérico ↔ Custódio a cada chunk.
   */
  estabilizarPreview?: boolean
}): string {
  const useSeguroDefeso =
    !opts.estabilizarPreview &&
    (opts.agentType === AGENT_SEGURO_DEFESO ||
      isSeguroDefesoStructured(opts.text))
  if (useSeguroDefeso) {
    const dedicated = montarHtmlSeguroDefeso({
      text: opts.text,
      adv: opts.adv,
      comMargens: opts.comMargens,
    })
    if (dedicated) return dedicated
  }
  const useSmRural =
    !opts.estabilizarPreview &&
    (opts.agentType === AGENT_SM_RURAL || isSmRuralStructured(opts.text))
  if (useSmRural) {
    const dedicated = montarHtmlSmRural({
      text: opts.text,
      adv: opts.adv,
      comMargens: opts.comMargens,
      estilo: opts.estilo,
      sexoParteAutora: opts.sexoParteAutora,
      nomeCliente: opts.nomeCliente,
    })
    if (dedicated) return dedicated
  }
  return montarHtmlPeticaoGenerico({
    ...opts,
    text: stripMarcadoresSm(opts.text),
  })
}
