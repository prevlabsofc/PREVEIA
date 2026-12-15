/**
 * Cliente: consome o stream NDJSON de /api/documento-editar
 * e aplica ops localmente na prévia.
 */

import {
  aplicarOpEmParagrafos,
  desfazerOpsEmParagrafos,
  paragrafosParaTexto,
  textoParaParagrafos,
  uidOp,
  type EdicaoStreamEvt,
  type OpAplicadaLocal,
  type ParagrafoDoc,
  type ParagrafoOp,
  type StatusOpLocal,
} from '@/lib/editor/paragrafo-ops'
import {
  ehPlanLimitReached,
  type PlanLimitReachedBody,
} from '@/lib/planos/plan-limite'

export type EstadoEdicaoAoVivo = {
  streaming: boolean
  mensagem: string | null
  paragrafosBase: ParagrafoDoc[]
  paragrafos: ParagrafoDoc[]
  ops: OpAplicadaLocal[]
  erro: string | null
  /** Pop-up de upgrade quando a API devolve PLAN_LIMIT_REACHED. */
  chatLimite: PlanLimitReachedBody | null
  done: boolean
  highlightOpId: string | null
  confirmacao: {
    kind: 'formatacao' | 'clausula'
    opId: string
    paragrafoId: string
    mensagem: string
  } | null
}

export function estadoEdicaoInicial(texto: string): EstadoEdicaoAoVivo {
  const pars = textoParaParagrafos(texto)
  return {
    streaming: false,
    mensagem: null,
    paragrafosBase: pars,
    paragrafos: pars,
    ops: [],
    erro: null,
    chatLimite: null,
    done: false,
    highlightOpId: null,
    confirmacao: null,
  }
}

export type HandlersEdicaoStream = {
  onEstado: (estado: EstadoEdicaoAoVivo) => void
}

/**
 * Dispara o stream de edição. Retorna função abort.
 * Consome 1 mensagem no servidor.
 */
export function iniciarEdicaoViaChat(opts: {
  instrucao: string
  texto: string
  documentId?: string | null
  signal?: AbortSignal
  onEstado: (e: EstadoEdicaoAoVivo) => void
}): { abort: () => void; promise: Promise<EstadoEdicaoAoVivo> } {
  const ac = new AbortController()
  if (opts.signal) {
    if (opts.signal.aborted) ac.abort()
    else opts.signal.addEventListener('abort', () => ac.abort(), { once: true })
  }

  let estado = estadoEdicaoInicial(opts.texto)
  estado = { ...estado, streaming: true }
  opts.onEstado(estado)

  const promise = (async () => {
    try {
      const res = await fetch('/api/documento-editar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instrucao: opts.instrucao,
          texto: opts.texto,
          documentId: opts.documentId || null,
        }),
        signal: ac.signal,
      })

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}))
        if (ehPlanLimitReached(errBody)) {
          estado = {
            ...estado,
            streaming: false,
            erro: null,
            chatLimite: errBody,
            done: true,
          }
          opts.onEstado(estado)
          return estado
        }
        const msg =
          String(
            (errBody as { error?: string; message?: string }).error ||
              (errBody as { message?: string }).message ||
              '',
          ) || `Falha HTTP ${res.status}`
        estado = {
          ...estado,
          streaming: false,
          erro: msg,
          chatLimite: null,
          done: true,
        }
        opts.onEstado(estado)
        return estado
      }

      if (!res.body) {
        estado = {
          ...estado,
          streaming: false,
          erro: 'Resposta sem corpo',
          done: true,
        }
        opts.onEstado(estado)
        return estado
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''
        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed) continue
          let evt: EdicaoStreamEvt
          try {
            evt = JSON.parse(trimmed) as EdicaoStreamEvt
          } catch {
            continue
          }
          estado = reduzirEvt(estado, evt)
          opts.onEstado(estado)
        }
      }

      if (!estado.done) {
        estado = { ...estado, streaming: false, done: true }
        opts.onEstado(estado)
      }
      return estado
    } catch (e: unknown) {
      if (ac.signal.aborted) {
        estado = { ...estado, streaming: false, done: true }
        opts.onEstado(estado)
        return estado
      }
      const msg = e instanceof Error ? e.message : 'Erro no stream'
      estado = { ...estado, streaming: false, erro: msg, done: true }
      opts.onEstado(estado)
      return estado
    }
  })()

  return {
    abort: () => ac.abort(),
    promise,
  }
}

function reduzirEvt(
  estado: EstadoEdicaoAoVivo,
  evt: EdicaoStreamEvt,
): EstadoEdicaoAoVivo {
  switch (evt.type) {
    case 'paragrafos':
      return {
        ...estado,
        paragrafosBase: evt.paragrafos,
        paragrafos: evt.paragrafos,
      }
    case 'mensagem':
      return { ...estado, mensagem: evt.text }
    case 'op': {
      const opId = uidOp()
      let status: StatusOpLocal = 'pendente'
      if (evt.op.riscoFormatacao) status = 'aguardando_formatacao'
      else if (evt.op.clausulaJuridica) status = 'aguardando_clausula'

      // Só aplica na prévia se não precisa confirmação prévia
      let paragrafos = estado.paragrafos
      let textoAntes: string | undefined
      let indiceDestino: number | undefined
      if (status === 'pendente') {
        const r = aplicarOpEmParagrafos(paragrafos, evt.op)
        paragrafos = r.paragrafos
        textoAntes = r.textoAntes
        indiceDestino = r.indiceDestino
      } else {
        const alvo = paragrafos.find((p) => p.id === evt.op.id)
        textoAntes = alvo?.texto
      }

      const local: OpAplicadaLocal = {
        ...evt.op,
        opId,
        status,
        textoAntes,
        indiceDestino,
      }

      const confirmacao =
        status === 'aguardando_formatacao' || status === 'aguardando_clausula'
          ? {
              kind:
                status === 'aguardando_formatacao'
                  ? ('formatacao' as const)
                  : ('clausula' as const),
              opId,
              paragrafoId: evt.op.id,
              mensagem:
                status === 'aguardando_formatacao'
                  ? 'Essa parte pode mudar a formatação (imagem, forma ou tabela). Confirma mesmo assim?'
                  : 'Esta alteração mexe em cláusula/citação jurídica. Confirme antes de aceitar.',
            }
          : estado.confirmacao

      return {
        ...estado,
        paragrafos,
        ops: [...estado.ops, local],
        highlightOpId: opId,
        // Só sobrescreve se ainda não há modal aberto
        confirmacao: estado.confirmacao ?? confirmacao,
      }
    }
    case 'confirmacao_necessaria': {
      // Alinha ao opId local pelo parágrafo (servidor gera id separado)
      const local = [...estado.ops]
        .reverse()
        .find(
          (o) =>
            o.id === evt.paragrafoId &&
            (o.status === 'aguardando_formatacao' ||
              o.status === 'aguardando_clausula'),
        )
      if (!local) return estado
      if (estado.confirmacao) return estado
      return {
        ...estado,
        confirmacao: {
          kind: evt.kind,
          opId: local.opId,
          paragrafoId: evt.paragrafoId,
          mensagem: evt.mensagem,
        },
      }
    }
    case 'done':
      return {
        ...estado,
        streaming: false,
        done: true,
        mensagem: evt.resumo || estado.mensagem,
      }
    case 'error':
      return {
        ...estado,
        streaming: false,
        done: true,
        erro: evt.message,
      }
    case 'cota':
      return estado
    default:
      return estado
  }
}

/** Confirma formatação/cláusula e aplica a op na prévia. */
export function confirmarOpPendente(
  estado: EstadoEdicaoAoVivo,
  opId: string,
  confirmar: boolean,
): EstadoEdicaoAoVivo {
  const idx = estado.ops.findIndex((o) => o.opId === opId)
  if (idx < 0) return { ...estado, confirmacao: null }
  const op = estado.ops[idx]!

  if (!confirmar) {
    const ops = estado.ops.map((o) =>
      o.opId === opId ? { ...o, status: 'recusada' as const } : o,
    )
    return { ...estado, ops, confirmacao: null, highlightOpId: null }
  }

  const r = aplicarOpEmParagrafos(estado.paragrafos, op)
  const ops = estado.ops.map((o) =>
    o.opId === opId
      ? {
          ...o,
          status: 'pendente' as const,
          textoAntes: r.textoAntes,
          indiceDestino: r.indiceDestino,
        }
      : o,
  )
  return {
    ...estado,
    paragrafos: r.paragrafos,
    ops,
    confirmacao: null,
    highlightOpId: opId,
  }
}

export function aceitarOp(
  estado: EstadoEdicaoAoVivo,
  opId: string,
): EstadoEdicaoAoVivo {
  return {
    ...estado,
    ops: estado.ops.map((o) =>
      o.opId === opId && o.status === 'pendente'
        ? { ...o, status: 'aceita' as const }
        : o,
    ),
  }
}

export function recusarOp(
  estado: EstadoEdicaoAoVivo,
  opId: string,
): EstadoEdicaoAoVivo {
  // Reconstroi a partir da base + só ops ainda válidas (exceto a recusada)
  const restantes = estado.ops.filter(
    (o) => o.opId !== opId && (o.status === 'pendente' || o.status === 'aceita'),
  )
  let pars = desfazerOpsEmParagrafos(estado.paragrafosBase, [])
  for (const o of restantes) {
    pars = aplicarOpEmParagrafos(pars, o).paragrafos
  }
  return {
    ...estado,
    paragrafos: pars,
    ops: estado.ops.map((o) =>
      o.opId === opId ? { ...o, status: 'recusada' as const } : o,
    ),
    highlightOpId: null,
  }
}

export function aceitarTudo(estado: EstadoEdicaoAoVivo): EstadoEdicaoAoVivo {
  return {
    ...estado,
    ops: estado.ops.map((o) =>
      o.status === 'pendente' ? { ...o, status: 'aceita' as const } : o,
    ),
  }
}

export function desfazerTudo(estado: EstadoEdicaoAoVivo): EstadoEdicaoAoVivo {
  return {
    ...estado,
    paragrafos: desfazerOpsEmParagrafos(estado.paragrafosBase, estado.ops),
    ops: estado.ops.map((o) =>
      o.status === 'pendente' || o.status === 'aceita'
        ? { ...o, status: 'recusada' as const }
        : o,
    ),
    highlightOpId: null,
  }
}

export function textoDoEstado(estado: EstadoEdicaoAoVivo): string {
  return paragrafosParaTexto(estado.paragrafos)
}

export function opsAceitasParaServidor(
  estado: EstadoEdicaoAoVivo,
): ParagrafoOp[] {
  return estado.ops
    .filter((o) => o.status === 'aceita')
    .map(({ op, id, texto, titulo, riscoFormatacao, clausulaJuridica }) => ({
      op,
      id,
      texto,
      titulo,
      riscoFormatacao,
      clausulaJuridica,
    }))
}

export async function persistirEdicaoAceita(opts: {
  documentId?: string | null
  estado: EstadoEdicaoAoVivo
  docxBase64?: string | null
  modeloArquivoPath?: string | null
}): Promise<{
  ok: boolean
  content?: string
  docxBase64?: string | null
  avisos?: string[]
  error?: string
}> {
  const ops = opsAceitasParaServidor(opts.estado)
  if (!ops.length) {
    return { ok: false, error: 'Nenhuma alteração aceita' }
  }
  const res = await fetch('/api/documento-editar/aplicar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      documentId: opts.documentId || null,
      ops,
      textoFinal: textoDoEstado(opts.estado),
      docxBase64: opts.docxBase64 || null,
      modeloArquivoPath: opts.modeloArquivoPath || null,
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    return {
      ok: false,
      error: String((data as { error?: string }).error || 'Falha ao salvar'),
    }
  }
  return {
    ok: true,
    content: String((data as { content?: string }).content || ''),
    docxBase64: (data as { docxBase64?: string | null }).docxBase64 ?? null,
    avisos: Array.isArray((data as { avisos?: string[] }).avisos)
      ? (data as { avisos: string[] }).avisos
      : [],
  }
}
