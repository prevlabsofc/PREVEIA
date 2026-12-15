import type { EstiloPeticao } from '@/lib/peticao-export'
import {
  chaveEstadoSugestao,
  CAMPO_HISTORICO_FATOS,
  CAMPO_OBSERVACOES_CLIENTE,
  type EstadoSugestaoCampo,
} from '@/lib/agentes/sm-rural-campos'
import { preencherMarcadoresNoTexto } from '@/lib/modelos-preenchimento/lgpd'
import type { ConteudoModeloPreenchimento } from '@/lib/modelos-preenchimento/tipos'
import type { EstadoFormularioModelo } from '@/lib/modelos-preenchimento/extrair'

export type ResultadoAplicarModelo = {
  formData: Record<string, string>
  contexto: string
  observacoesCliente: string
  provas: string[]
  estiloPeticao?: EstiloPeticao
  corPeticao?: string
  pendenciasMarcadores: string[]
  textosSubstituidos: string[]
}

function campoTextoEditado(
  form: Record<string, string>,
  key: string,
  valorAtual: string,
): boolean {
  const est = form[chaveEstadoSugestao(key)]
  if (est === 'editada' || est === 'apagada') return true
  return Boolean(valorAtual.trim())
}

export function listarTextosJaEditados(
  estado: EstadoFormularioModelo,
  conteudo: ConteudoModeloPreenchimento,
): string[] {
  const editados: string[] = []
  for (const key of Object.keys(conteudo.textos)) {
    let atual = ''
    if (key === CAMPO_HISTORICO_FATOS || key === 'contexto') {
      atual = estado.contexto || estado.formData.contexto || ''
    } else if (key === CAMPO_OBSERVACOES_CLIENTE || key === 'observacoes_cliente') {
      atual =
        estado.observacoesCliente ||
        estado.formData.observacoes_cliente ||
        ''
    } else {
      atual = estado.formData[key] || ''
    }
    if (campoTextoEditado(estado.formData, key, atual)) editados.push(key)
  }
  return editados
}

export function aplicarModeloPreenchimento(
  estado: EstadoFormularioModelo,
  conteudo: ConteudoModeloPreenchimento,
  opts?: { substituirTextosEditados?: boolean },
): ResultadoAplicarModelo {
  const substituir = opts?.substituirTextosEditados ?? false
  const formData = { ...estado.formData }
  let contexto = estado.contexto ?? formData.contexto ?? ''
  let observacoesCliente =
    estado.observacoesCliente ?? formData.observacoes_cliente ?? ''
  const provas = [...(estado.provas ?? [])]
  let estiloPeticao = estado.estiloPeticao
  let corPeticao = estado.corPeticao
  const pendenciasMarcadores: string[] = []
  const textosSubstituidos: string[] = []

  const setEstadoSugestao = (campo: string, st: EstadoSugestaoCampo) => {
    formData[chaveEstadoSugestao(campo)] = st
  }

  for (const [key, raw] of Object.entries(conteudo.textos)) {
    let atual = ''
    if (key === CAMPO_HISTORICO_FATOS || key === 'contexto') {
      atual = contexto
    } else if (key === CAMPO_OBSERVACOES_CLIENTE || key === 'observacoes_cliente') {
      atual = observacoesCliente
    } else {
      atual = formData[key] || ''
    }
    const edited = campoTextoEditado(formData, key, atual)
    if (edited && !substituir) continue

    const { texto, pendencias } = preencherMarcadoresNoTexto(raw, formData)
    pendenciasMarcadores.push(...pendencias)

    if (key === CAMPO_HISTORICO_FATOS || key === 'contexto') {
      contexto = texto
      formData.contexto = texto
    } else if (key === CAMPO_OBSERVACOES_CLIENTE || key === 'observacoes_cliente') {
      observacoesCliente = texto
      formData.observacoes_cliente = texto
    } else {
      formData[key] = texto
    }
    setEstadoSugestao(key, 'intacta')
    formData[`_modelo_texto:${key}`] = raw
    textosSubstituidos.push(key)
  }

  for (const [key, val] of Object.entries(conteudo.marcacoes)) {
    if (key === '_provas' && Array.isArray(val)) {
      if (!provas.length) {
        provas.splice(0, provas.length, ...val.map(String))
      }
      continue
    }
    if (key === '_estilo_peticao' && typeof val === 'string') {
      if (!estiloPeticao) estiloPeticao = val as EstiloPeticao
      continue
    }
    if (key === '_cor_peticao' && typeof val === 'string') {
      if (!corPeticao) corPeticao = val
      continue
    }
    const atual = (formData[key] || '').trim()
    if (atual) continue
    if (typeof val === 'string' || typeof val === 'boolean') {
      formData[key] = String(val)
    }
  }

  return {
    formData,
    contexto,
    observacoesCliente,
    provas,
    estiloPeticao,
    corPeticao,
    pendenciasMarcadores,
    textosSubstituidos,
  }
}