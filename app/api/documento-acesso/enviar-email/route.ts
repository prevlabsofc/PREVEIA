import { Resend } from 'resend'
import { emailDocumentoPronto } from '@/lib/email/layout'
import { conteudoParaDocxBuffer, slugArquivo } from '@/lib/exportacao/docx-servidor'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { rateLimit } from '@/lib/rateLimit'
import { ipDaRequisicao } from '@/lib/planos/anti-abuso'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_DESTINATARIOS = 5

function parseDestinatarios(raw: unknown): string[] {
  const texto = Array.isArray(raw)
    ? raw.map((x) => String(x || '')).join(',')
    : String(raw || '')
  const lista = texto
    .split(/[,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
  return [...new Set(lista)]
}

function mascararEmail(email: string): string {
  const [user, domain] = email.split('@')
  if (!user || !domain) return '***'
  const head = user.slice(0, 1)
  return `${head}***@${domain}`
}

type BodyEmail = {
  to?: unknown
  url?: unknown
  title?: unknown
  escritorio?: unknown
  content?: unknown
  anexarDocx?: unknown
  documentId?: unknown
}

/**
 * POST — envia link público do documento (+ .docx por padrão).
 * Body: { to, url, title?, escritorio?, content?, anexarDocx?, documentId? }
 * `to` aceita vários e-mails separados por vírgula (máx. 5).
 */
export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ ok: false, erro: 'unauthorized', codigo: 'unauthorized' }, { status: 401 })
  }

  const ip = ipDaRequisicao(req)
  if (!rateLimit(`doc-email:${sessao.user.id}:${ip}`, 8, 60_000)) {
    return Response.json(
      { ok: false, erro: 'Muitos envios. Aguarde 1 minuto.', codigo: 'rate_limit' },
      { status: 429 },
    )
  }

  let body: BodyEmail
  try {
    body = (await req.json()) as BodyEmail
  } catch {
    return Response.json(
      { ok: false, erro: 'JSON inválido', codigo: 'body_invalido' },
      { status: 400 },
    )
  }

  const destinatarios = parseDestinatarios(body.to)
  const url = String(body.url || '').trim()
  const title = String(body.title || 'Documento jurídico').slice(0, 200)
  const escritorio = String(body.escritorio || '').trim() || 'Marple'
  const anexarDocx = body.anexarDocx !== false
  const content = String(body.content || '').trim()

  if (destinatarios.length === 0) {
    return Response.json(
      { ok: false, erro: 'Informe ao menos um e-mail.', codigo: 'email_invalido' },
      { status: 400 },
    )
  }
  if (destinatarios.length > MAX_DESTINATARIOS) {
    return Response.json(
      {
        ok: false,
        erro: `No máximo ${MAX_DESTINATARIOS} destinatários por envio.`,
        codigo: 'email_limite',
      },
      { status: 400 },
    )
  }
  const invalidos = destinatarios.filter((e) => !EMAIL_RE.test(e))
  if (invalidos.length > 0) {
    return Response.json(
      { ok: false, erro: 'Há e-mail com formato inválido.', codigo: 'email_invalido' },
      { status: 400 },
    )
  }
  if (!url.includes('/documento/')) {
    return Response.json(
      { ok: false, erro: 'URL de documento inválida.', codigo: 'url_invalida' },
      { status: 400 },
    )
  }

  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    console.error('[documento-acesso/enviar-email] codigo=resend_nao_configurado')
    return Response.json(
      {
        ok: false,
        erro: 'Envio de e-mail não configurado.',
        codigo: 'resend_nao_configurado',
      },
      { status: 500 },
    )
  }

  const { html, text } = emailDocumentoPronto({
    tituloDocumento: title,
    escritorio,
    url,
    temAnexoDocx: anexarDocx && content.length > 20,
  })

  const attachments: Array<{ filename: string; content: Buffer }> = []
  if (anexarDocx && content.length > 20) {
    try {
      const buf = await conteudoParaDocxBuffer(content, title)
      attachments.push({
        filename: `${slugArquivo(title, 'peticao')}.docx`,
        content: buf,
      })
    } catch {
      console.error('[documento-acesso/enviar-email] codigo=falha_docx')
      return Response.json(
        {
          ok: false,
          erro: 'Não foi possível gerar o anexo .docx.',
          codigo: 'falha_docx',
        },
        { status: 500 },
      )
    }
  }

  try {
    const { logResendError, RESEND_REPLY_TO, resendFromEmail } = await import(
      '@/lib/resend-from'
    )
    const resend = new Resend(apiKey)
    const from = resendFromEmail()
    const { error } = await resend.emails.send({
      from,
      replyTo: RESEND_REPLY_TO,
      to: destinatarios,
      subject: `Sua petição está pronta — ${title}`,
      html,
      text,
      ...(attachments.length
        ? {
            attachments: attachments.map((a) => ({
              filename: a.filename,
              content: a.content,
            })),
          }
        : {}),
    })
    if (error) {
      const motivo = logResendError('documento-acesso/enviar-email', error)
      const statusCode =
        error && typeof error === 'object' && 'statusCode' in error
          ? Number((error as { statusCode?: unknown }).statusCode)
          : NaN
      console.error(
        `[documento-acesso/enviar-email] codigo=falha_envio status=${Number.isFinite(statusCode) ? statusCode : 'n/a'}`,
      )
      return Response.json(
        {
          ok: false,
          erro: motivo || 'Não foi possível enviar o e-mail.',
          codigo: 'falha_envio',
        },
        { status: 502 },
      )
    }

    const mascarados = destinatarios.map(mascararEmail)
    return Response.json({
      ok: true,
      enviados: mascarados,
      mensagem: `E-mail enviado para ${mascarados.join(', ')}`,
    })
  } catch (e) {
    const { logResendError } = await import('@/lib/resend-from')
    logResendError('documento-acesso/enviar-email', e)
    console.error('[documento-acesso/enviar-email] codigo=excecao')
    return Response.json(
      {
        ok: false,
        erro: 'Falha ao enviar o e-mail. Tente de novo.',
        codigo: 'excecao',
      },
      { status: 500 },
    )
  }
}
