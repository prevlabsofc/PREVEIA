import { carregarAssinaturaEscritorio } from '@/lib/assinatura-escritorio'
import {
  downloadLiberado,
  MSG_DOWNLOAD_BLOQUEADO_REVISAO,
  MSG_REVISAO_ERRO,
  normalizarRevisaoStatus,
} from '@/lib/documento-revisao'
import { montarDocxPeticao } from '@/lib/montar-docx-peticao'
import { acessoDoUsuario, sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  type DadosAdvogadoPeticao,
  normalizarEstiloPeticao,
} from '@/lib/peticao-export'
import {
  aplicarLogoNoAdv,
  montarLogoCabecalho,
} from '@/lib/documento-logo-server'
import {
  ERRO_GERACAO_INTERROMPIDA,
  isSmRuralStructured,
  validarCompletudeSmRural,
} from '@/lib/peticao-sm-rural'

export const runtime = 'nodejs'

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Recusa download se o documento existir e ainda não estiver revisado. */
async function checarRevisaoDocumento(
  documentId: string,
): Promise<Response | null> {
  try {
    const admin = createAdminClient()
    const { data, error } = await admin
      .from('documents')
      .select('id, revisao_status')
      .eq('id', documentId)
      .maybeSingle()

    if (error) {
      // Coluna ausente até aplicar migration E — não bloqueia legado
      if (/revisao_status/i.test(error.message)) return null
      console.warn('[gerar-documento-docx] revisao:', error.message)
      return null
    }
    if (!data) {
      return Response.json({ error: 'Documento não encontrado.' }, { status: 404 })
    }

    const status = normalizarRevisaoStatus(data.revisao_status)
    if (downloadLiberado(status)) return null

    if (status === 'erro') {
      return Response.json(
        { error: MSG_REVISAO_ERRO, revisao_status: status, code: 'revisao_erro' },
        { status: 409 },
      )
    }

    return Response.json(
      {
        error: MSG_DOWNLOAD_BLOQUEADO_REVISAO,
        revisao_status: status || 'em_revisao',
        code: 'revisao_pendente',
      },
      { status: 409 },
    )
  } catch (err) {
    console.warn('[gerar-documento-docx] checarRevisao:', err)
    return null
  }
}

const MAX_TIMELINE_PNG_BYTES = 8 * 1024 * 1024

/** PNG da timeline rasterizado no cliente (opcional). */
function lerTimelinePng(body: Record<string, unknown>) {
  const raw =
    typeof body.timelinePngBase64 === 'string' ? body.timelinePngBase64.trim() : ''
  if (!raw) return null
  const b64 = raw.replace(/^data:image\/png;base64,/i, '')
  const png = new Uint8Array(Buffer.from(b64, 'base64'))
  const isPng =
    png.length > 24 &&
    png[0] === 0x89 &&
    png[1] === 0x50 &&
    png[2] === 0x4e &&
    png[3] === 0x47
  if (!isPng || png.length > MAX_TIMELINE_PNG_BYTES) {
    console.error(
      '[gerar-documento-docx] timelinePngBase64 inválido ou grande demais; ignorado.',
      { bytes: png.length, isPng },
    )
    return null
  }
  const num = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined
  return {
    png,
    widthPx: num(body.timelineWidthPx),
    heightPx: num(body.timelineHeightPx),
  }
}

export async function POST(request: Request) {
  try {
    let body: Record<string, unknown>
    try {
      body = (await request.json()) as Record<string, unknown>
    } catch {
      return Response.json(
        { error: 'Body JSON inválido. Envie text e dados do advogado.' },
        { status: 400 },
      )
    }

    const text = typeof body.text === 'string' ? body.text : ''
    if (!text.trim()) {
      return Response.json(
        { error: 'Texto da petição ausente.' },
        { status: 400 },
      )
    }

    const advRaw = (body.advogado || body.adv || {}) as DadosAdvogadoPeticao
    const estilo = normalizarEstiloPeticao(body.estilo)
    const agentType =
      typeof body.agentType === 'string' ? body.agentType : null
    const sexoParteAutora =
      typeof body.sexoParteAutora === 'string' ? body.sexoParteAutora : null
    const fileName =
      typeof body.fileName === 'string' && body.fileName.trim()
        ? body.fileName.trim().replace(/\.docx$/i, '')
        : 'peticao'

    if (agentType === 'salario-maternidade-rural' || isSmRuralStructured(text)) {
      const check = validarCompletudeSmRural(text)
      if (!check.ok) {
        return Response.json(
          { error: check.motivo || ERRO_GERACAO_INTERROMPIDA },
          { status: 422 },
        )
      }
    }

    const documentIdRaw =
      typeof body.documentId === 'string'
        ? body.documentId.trim()
        : typeof body.document_id === 'string'
          ? body.document_id.trim()
          : ''
    if (documentIdRaw && UUID.test(documentIdRaw)) {
      const bloqueio = await checarRevisaoDocumento(documentIdRaw)
      if (bloqueio) return bloqueio
    }

    const sessao = await sessaoDaRequisicao(request).catch(() => null)
    const assinatura = sessao
      ? await carregarAssinaturaEscritorio(sessao.supabase, sessao.user.id)
      : null

    // logo_align + incluir_logo chegam do client (DownloadButtons) e são
    // reforçados no server; se faltar logo_url, resolve office/lawyer.
    let adv = advRaw
    if (sessao) {
      const acesso = await acessoDoUsuario(sessao.supabase, sessao.user.id)
      const logoCab = await montarLogoCabecalho({
        supabase: sessao.supabase,
        userId: sessao.user.id,
        officeId: acesso.officeId,
        body,
        adv: advRaw,
      })
      adv = aplicarLogoNoAdv(advRaw, logoCab)
    }

    const buffer = await montarDocxPeticao({
      text,
      adv,
      estilo,
      agentType,
      sexoParteAutora,
      timelinePng: lerTimelinePng(body),
      assinatura,
    })

    const safeName = fileName.replace(/[^\w\-À-ÿ]+/gi, '_').slice(0, 80)
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${safeName}.docx"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    console.error('[gerar-documento-docx]', err)
    const msg = err instanceof Error ? err.message : ''
    return Response.json(
      {
        error:
          msg === ERRO_GERACAO_INTERROMPIDA
            ? ERRO_GERACAO_INTERROMPIDA
            : 'Não foi possível gerar o Word (.docx). Tente novamente.',
      },
      { status: 500 },
    )
  }
}
