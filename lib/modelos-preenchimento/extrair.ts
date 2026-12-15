import type { EstiloPeticao } from '@/lib/peticao-export'
import {
  chaveSalvavelEmModelo,
  ehChaveDadoCliente,
} from '@/lib/modelos-preenchimento/schema-campos'
import type { ConteudoModeloPreenchimento } from '@/lib/modelos-preenchimento/tipos'
import {
  CAMPO_HISTORICO_FATOS,
  CAMPO_OBSERVACOES_CLIENTE,
} from '@/lib/agentes/sm-rural-campos'

export type EstadoFormularioModelo = {
  formData: Record<string, string>
  contexto?: string
  observacoesCliente?: string
  provas?: string[]
  estiloPeticao?: EstiloPeticao
  corPeticao?: string
}

function valorTextoCampo(
  key: string,
  estado: EstadoFormularioModelo,
): string {
  if (key === CAMPO_HISTORICO_FATOS || key === 'contexto') {
    return estado.contexto ?? estado.formData.contexto ?? ''
  }
  if (key === CAMPO_OBSERVACOES_CLIENTE || key === 'observacoes_cliente') {
    return (
      estado.observacoesCliente ?? estado.formData.observacoes_cliente ?? ''
    )
  }
  return estado.formData[key] ?? ''
}

export function extrairConteudoSavavel(
  tipoPeca: string,
  estado: EstadoFormularioModelo,
  chavesIncluir?: { textos?: string[]; marcacoes?: string[] },
): ConteudoModeloPreenchimento {
  const textos: Record<string, string> = {}
  const marcacoes: Record<string, string | string[] | boolean> = {}

  const incluirTexto = (key: string) =>
    !chavesIncluir?.textos || chavesIncluir.textos.includes(key)
  const incluirMarc = (key: string) =>
    !chavesIncluir?.marcacoes || chavesIncluir.marcacoes.includes(key)

  const keysForm = new Set(Object.keys(estado.formData))
  keysForm.add('contexto')
  keysForm.add('observacoes_cliente')

  for (const key of keysForm) {
    const tipo = chaveSalvavelEmModelo(tipoPeca, key)
    if (tipo === 'texto' && incluirTexto(key)) {
      const v = valorTextoCampo(key, estado).trim()
      if (v) textos[key] = valorTextoCampo(key, estado)
    } else if (tipo === 'marcacao' && incluirMarc(key)) {
      const v = estado.formData[key]
      if (v != null && String(v).trim()) marcacoes[key] = String(v).trim()
    }
  }

  if (chaveSalvavelEmModelo(tipoPeca, '_provas') === 'marcacao' && incluirMarc('_provas')) {
    const p = estado.provas?.filter(Boolean) ?? []
    if (p.length) marcacoes._provas = p
  }
  if (
    chaveSalvavelEmModelo(tipoPeca, '_estilo_peticao') === 'marcacao' &&
    incluirMarc('_estilo_peticao') &&
    estado.estiloPeticao
  ) {
    marcacoes._estilo_peticao = estado.estiloPeticao
  }
  if (
    chaveSalvavelEmModelo(tipoPeca, '_cor_peticao') === 'marcacao' &&
    incluirMarc('_cor_peticao') &&
    estado.corPeticao
  ) {
    marcacoes._cor_peticao = estado.corPeticao
  }

  return { textos, marcacoes }
}

/** Remove chaves de dado do cliente do payload (servidor). */
export function sanitizarConteudoModelo(
  tipoPeca: string,
  conteudo: ConteudoModeloPreenchimento,
): ConteudoModeloPreenchimento {
  const textos: Record<string, string> = {}
  const marcacoes: Record<string, string | string[] | boolean> = {}
  for (const [k, v] of Object.entries(conteudo.textos || {})) {
    if (ehChaveDadoCliente(k, tipoPeca)) continue
    if (chaveSalvavelEmModelo(tipoPeca, k) === 'texto') textos[k] = v
  }
  for (const [k, v] of Object.entries(conteudo.marcacoes || {})) {
    if (ehChaveDadoCliente(k, tipoPeca)) continue
    if (chaveSalvavelEmModelo(tipoPeca, k) === 'marcacao') marcacoes[k] = v
  }
  return { textos, marcacoes }
}