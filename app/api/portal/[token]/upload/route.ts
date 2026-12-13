import { randomUUID } from 'crypto'
import { CHECKLIST_ANEXO_AGENT_TYPE } from '@/lib/checklist-inss'
import {
  BUCKET_ARMAZENAMENTO,
  checarUploadAntes,
  registrarArquivoAposUpload,
} from '@/lib/armazenamento'
import { criarNotificacoes, NOTIF_TIPO } from '@/lib/notifications'
import { rateLimit } from '@/lib/rateLimit'
import { registrarAcessoPortal } from '@/lib/portal/acesso'
import { gerarResumoUploadPortal } from '@/lib/portal/resumo-upload'
import {
  adminPortal,
  buscarLinkPorToken,
  carregarClienteAdmin,
  responsavelDoCliente,
  statusEfetivoLink,
} from '@/lib/portal/server'
import {
  atrasoUniforme,
  ipDaRequisicao,
  userAgentDaRequisicao,
} from '@/lib/portal/tokens'
import { validarUploadBuffer } from '@/lib/seguranca/upload'
import { checarRateLimit, RATE_UPLOAD, resposta429 } from '@/lib/seguranca'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const ERRO_GENERICO = { error: 'link_indisponivel' as const }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const MIMES_OK = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
])

export async function POST(
  req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const started = Date.now()
  try {
    const { token } = await ctx.params
    const link = await buscarLinkPorToken(token)
    if (!link) {
      await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
      return Response.json(ERRO_GENERICO, { status: 404 })
    }

    const status = await statusEfetivoLink(link)
    if (status !== 'ativo') {
      await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
      return Response.json(ERRO_GENERICO, { status: 404 })
    }

    if (!link.identity_confirmed_at || !link.lgpd_aceito_em) {
      return Response.json(
        { error: 'acesso_incompleto' },
        { status: 403 },
      )
    }

    const ip = ipDaRequisicao(req) || 'unknown'
    const rl = await checarRateLimit({
      chave: `portal-upload:${link.id}:${ip}`,
      limite: RATE_UPLOAD.limite,
      janelaSegundos: RATE_UPLOAD.janelaSegundos,
      ip,
      rota: '/api/portal/[token]/upload',
    })
    if (!rl.ok) return resposta429()
    // Fallback legado em memória
    if (!rateLimit(`portal-upload:${link.id}:${ip}`, 20, 60_000)) {
      return resposta429()
    }

    const ct = req.headers.get('content-type') || ''
    if (!ct.includes('multipart/form-data')) {
      return Response.json(
        { error: 'Envie multipart/form-data com file.' },
        { status: 400 },
      )
    }

    const fd = await req.formData()
    const file = fd.get('file')
    const checklistItemId = String(fd.get('checklist_item_id') || '').trim()

    if (!(file instanceof File)) {
      return Response.json({ error: 'Arquivo obrigatório.' }, { status: 400 })
    }
    if (!UUID.test(checklistItemId)) {
      return Response.json({ error: 'item_invalido' }, { status: 400 })
    }

    const mime = (file.type || 'application/octet-stream').toLowerCase()
    const nome = file.name || 'documento'
    const isPdf = mime === 'application/pdf' || /\.pdf$/i.test(nome)
    const isImg =
      mime.startsWith('image/') ||
      /\.(jpe?g|png|webp|heic|heif)$/i.test(nome)

    if (!isPdf && !isImg) {
      return Response.json(
        { error: 'tipo_nao_permitido', message: 'Envie foto (JPG/PNG) ou PDF.' },
        { status: 400 },
      )
    }
    if (mime && !MIMES_OK.has(mime) && !isPdf && !isImg) {
      return Response.json({ error: 'tipo_nao_permitido' }, { status: 400 })
    }

    const admin = adminPortal()
    const { data: item } = await admin
      .from('portal_checklist_itens')
      .select('id, titulo, client_id')
      .eq('id', checklistItemId)
      .eq('client_id', link.client_id)
      .maybeSingle()

    if (!item) {
      return Response.json({ error: 'item_nao_encontrado' }, { status: 404 })
    }

    const cliente = await carregarClienteAdmin(link.client_id)
    if (!cliente) {
      return Response.json(ERRO_GENERICO, { status: 404 })
    }

    const responsavel =
      responsavelDoCliente(cliente) || link.created_by
    if (!responsavel) {
      return Response.json(
        { error: 'sem_responsavel', message: 'Escritório sem responsável cadastrado.' },
        { status: 400 },
      )
    }

    const checagem = await checarUploadAntes(admin, responsavel, {
      name: nome,
      size: file.size,
      type: mime,
    })
    if (!checagem.ok) {
      return Response.json(
        { error: checagem.codigo, message: checagem.message },
        { status: checagem.codigo === 'espaco_cheio' ? 403 : 400 },
      )
    }

    const bytes = Buffer.from(await file.arrayBuffer())
    const magic = validarUploadBuffer({
      buffer: bytes,
      nome,
      mimeDeclarado: mime,
      mimesPermitidos: [
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/heic',
      ],
    })
    if (!magic.ok) {
      return Response.json(
        { error: magic.codigo, message: magic.message },
        { status: 400 },
      )
    }
    const ext =
      magic.mimeDetectado === 'application/pdf'
        ? 'pdf'
        : magic.mimeDetectado.includes('png')
          ? 'png'
          : magic.mimeDetectado.includes('webp')
            ? 'webp'
            : magic.mimeDetectado.includes('heic')
              ? 'heic'
              : 'jpg'
    const path = `portal/${link.client_id}/${checklistItemId}/${randomUUID()}.${ext}`

    const { error: upErr } = await admin.storage
      .from(BUCKET_ARMAZENAMENTO)
      .upload(path, bytes, {
        contentType: mime || (isPdf ? 'application/pdf' : 'image/jpeg'),
        upsert: false,
      })

    if (upErr) {
      return Response.json(
        { error: 'falha_upload', message: upErr.message },
        { status: 500 },
      )
    }

    const registrado = await registrarArquivoAposUpload(admin, {
      userId: responsavel,
      path,
      nome,
      mime: mime || (isPdf ? 'application/pdf' : 'image/jpeg'),
      sizeBytes: file.size,
      bucket: BUCKET_ARMAZENAMENTO,
      clientId: link.client_id,
      contexto: 'cliente',
    })

    if (!registrado.ok) {
      await admin.storage.from(BUCKET_ARMAZENAMENTO).remove([path])
      return Response.json(
        { error: 'falha_registro', message: registrado.error },
        { status: 400 },
      )
    }

    const { data: doc } = await admin
      .from('documents')
      .insert({
        lawyer_id: responsavel,
        office_id: link.office_id || cliente.office_id || null,
        client_id: link.client_id,
        client_name: cliente.name || null,
        agent_type: CHECKLIST_ANEXO_AGENT_TYPE,
        title: item.titulo || nome,
        content: `Documento enviado pelo cliente via portal: ${nome}`,
        status: 'uploaded',
        form_data: {
          checklist_item: item.titulo,
          file_name: nome,
          mime,
          size: file.size,
          origem: 'portal_cliente',
          storage_path: path,
          portal_upload: true,
        },
      })
      .select('id')
      .maybeSingle()

    const { data: uploadRow } = await admin
      .from('portal_uploads')
      .insert({
        client_id: link.client_id,
        office_id: link.office_id || cliente.office_id || null,
        link_id: link.id,
        checklist_item_id: checklistItemId,
        armazenamento_arquivo_id: registrado.arquivo.id,
        document_id: doc?.id ?? null,
        bucket: BUCKET_ARMAZENAMENTO,
        path,
        nome,
        mime,
        size_bytes: file.size,
      })
      .select('id, nome, created_at')
      .single()

    await admin
      .from('portal_checklist_itens')
      .update({
        status: 'enviado',
        updated_at: new Date().toISOString(),
      })
      .eq('id', checklistItemId)

    await registrarAcessoPortal(admin, {
      linkId: link.id,
      clientId: link.client_id,
      officeId: link.office_id,
      acao: 'upload',
      ip: ipDaRequisicao(req),
      userAgent: userAgentDaRequisicao(req),
      meta: { checklist_item_id: checklistItemId, nome },
    })

    await criarNotificacoes(admin, {
      userIds: [responsavel],
      titulo: `Documento no portal: ${item.titulo}`,
      tipo: NOTIF_TIPO.info,
      corpo: `${cliente.name || 'Cliente'} enviou "${nome}" pelo portal.`,
      link: `/clientes/${link.client_id}`,
      officeId: link.office_id || cliente.office_id || null,
      refId: uploadRow?.id || null,
      preferRpc: true,
    })

    // Resumo em background (não bloqueia resposta)
    void gerarResumoUploadPortal({
      admin,
      file,
      storagePath: path,
      nomeArquivo: nome,
      mime,
      userId: responsavel,
      officeId: link.office_id || cliente.office_id || null,
    })

    return Response.json({
      ok: true,
      upload: uploadRow,
    })
  } catch (e) {
    console.error('[portal/upload]', e)
    await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
    return Response.json({ error: 'falha_upload' }, { status: 500 })
  }
}
