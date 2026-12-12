/**
 * Monta o zip de Exportar tudo em background, sobe no Storage,
 * notifica no app e envia e-mail com link assinado (7 dias).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import PizZip from 'pizzip'
import * as XLSX from 'xlsx'
import { asRows } from '@/lib/supabase/as-db-patch'
import { criarNotificacoes, NOTIF_TIPO } from '@/lib/notifications'
import { appBaseUrl } from '@/lib/pagamentos/constantes'
import {
  BUCKET_EXPORTACOES,
  EXPORT_LINK_DIAS,
  EXPORT_LINK_SEGUNDOS,
} from '@/lib/exportacao/constantes'
import {
  conteudoParaDocxBuffer,
  slugArquivo,
} from '@/lib/exportacao/docx-servidor'
import type { EscopoExportacao, ExportItensResumo } from '@/lib/exportacao/tipos'
import { BUCKET_MODELOS_PESSOAIS } from '@/lib/modelos-pessoais/tipos'
import { BUCKET_ANEXOS } from '@/lib/anexos/types'
import { BUCKET_ARMAZENAMENTO } from '@/lib/armazenamento/tipos'

type DocRow = {
  id: string
  title: string | null
  content: string | null
  agent_type: string | null
  lawyer_id: string | null
  client_id: string | null
}

type ClienteRow = {
  id: string
  name: string | null
  cpf: string | null
  email: string | null
  phone: string | null
  whatsapp: string | null
  status: string | null
  city: string | null
  state: string | null
  address: string | null
  birth_date: string | null
  notes: string | null
  assigned_lawyer_id: string | null
  lawyer_id: string | null
  created_at: string | null
}

type ModeloRow = {
  id: string
  nome: string | null
  conteudo: string | null
  preview_clone: string | null
  arquivo_template_path: string | null
  lawyer_id: string | null
  autor_id: string | null
}

type AnexoRow = {
  id: string
  bucket: string
  path: string
  nome: string | null
  client_id: string | null
  lawyer_id: string | null
}

function ehContrato(agentType: string | null): boolean {
  const t = String(agentType || '').toLowerCase()
  return t === 'contrato' || t.startsWith('contrato')
}

function ehPeticaoOuDoc(agentType: string | null): boolean {
  if (ehContrato(agentType)) return false
  return true
}

async function atualizarSolicitacao(
  admin: SupabaseClient,
  id: string,
  patch: Record<string, unknown>,
) {
  await admin
    .from('exportacao_solicitacoes')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
}

async function baixarStorage(
  admin: SupabaseClient,
  bucket: string,
  path: string,
): Promise<Buffer | null> {
  try {
    const { data, error } = await admin.storage.from(bucket).download(path)
    if (error || !data) return null
    return Buffer.from(await data.arrayBuffer())
  } catch {
    return null
  }
}

export async function processarExportacaoSolicitacao(
  admin: SupabaseClient,
  solicitacaoId: string,
  escopo: EscopoExportacao,
): Promise<{ ok: boolean; error?: string }> {
  const agora = new Date()
  await atualizarSolicitacao(admin, solicitacaoId, {
    status: 'processando',
    started_at: agora.toISOString(),
  })

  const resumo: ExportItensResumo = {
    peticoes: 0,
    contratos: 0,
    modelos: 0,
    clientes: 0,
    anexos: 0,
    falhas: [],
  }

  try {
    const zip = new PizZip()

    // ---- Documentos (petições / contratos) ----
    let docsQuery = admin
      .from('documents')
      .select('id, title, content, agent_type, lawyer_id, client_id')
      .eq('office_id', escopo.officeId)
      .or('is_exemplo.is.null,is_exemplo.eq.false')
      .limit(2000)

    if (!escopo.isOwner) {
      docsQuery = docsQuery.eq('lawyer_id', escopo.lawyerId)
    }

    const { data: docsRaw, error: docsErr } = await docsQuery
    if (docsErr) resumo.falhas?.push(`docs: ${docsErr.message}`)

    for (const doc of asRows<DocRow[]>(docsRaw || [])) {
      const titulo = slugArquivo(doc.title || doc.id.slice(0, 8), 'documento')
      const pasta = ehContrato(doc.agent_type) ? 'contratos' : 'peticoes'
      try {
        const buf = await conteudoParaDocxBuffer(
          doc.content || '',
          doc.title || titulo,
        )
        zip.file(`${pasta}/${titulo}_${doc.id.slice(0, 8)}.docx`, buf)
        if (ehContrato(doc.agent_type)) resumo.contratos += 1
        else if (ehPeticaoOuDoc(doc.agent_type)) resumo.peticoes += 1
      } catch (e) {
        resumo.falhas?.push(
          `doc ${doc.id}: ${e instanceof Error ? e.message : 'erro'}`,
        )
      }
    }

    // ---- Modelos pessoais ----
    let modelosQuery = admin
      .from('modelos_pessoais')
      .select(
        'id, nome, conteudo, preview_clone, arquivo_template_path, lawyer_id, autor_id',
      )
      .eq('office_id', escopo.officeId)
      .limit(1000)

    if (!escopo.isOwner) {
      modelosQuery = modelosQuery.or(
        `lawyer_id.eq.${escopo.lawyerId},autor_id.eq.${escopo.lawyerId}`,
      )
    }

    const { data: modelosRaw, error: modErr } = await modelosQuery
    if (modErr) {
      // tabela pode não existir em alguns ambientes
      if (!/does not exist|schema cache|Could not find/i.test(modErr.message)) {
        resumo.falhas?.push(`modelos: ${modErr.message}`)
      }
    } else {
      for (const m of asRows<ModeloRow[]>(modelosRaw || [])) {
        const nome = slugArquivo(m.nome || m.id.slice(0, 8), 'modelo')
        let buf: Buffer | null = null
        if (m.arquivo_template_path) {
          buf = await baixarStorage(
            admin,
            BUCKET_MODELOS_PESSOAIS,
            m.arquivo_template_path,
          )
        }
        if (!buf) {
          buf = await conteudoParaDocxBuffer(
            m.conteudo || m.preview_clone || '',
            m.nome || nome,
          )
        }
        zip.file(`modelos/${nome}_${m.id.slice(0, 8)}.docx`, buf)
        resumo.modelos += 1
      }
    }

    // ---- Clientes (xlsx) ----
    let clientesQuery = admin
      .from('clients')
      .select(
        'id, name, cpf, email, phone, whatsapp, status, city, state, address, birth_date, notes, assigned_lawyer_id, lawyer_id, created_at',
      )
      .eq('office_id', escopo.officeId)
      .or('is_exemplo.is.null,is_exemplo.eq.false')
      .limit(5000)

    if (!escopo.isOwner && !escopo.verTodosClientes) {
      clientesQuery = clientesQuery.or(
        `lawyer_id.eq.${escopo.lawyerId},assigned_lawyer_id.eq.${escopo.lawyerId}`,
      )
    }

    const { data: clientesRaw, error: cliErr } = await clientesQuery
    if (cliErr) resumo.falhas?.push(`clientes: ${cliErr.message}`)

    const clientes = asRows<ClienteRow[]>(clientesRaw || [])
    resumo.clientes = clientes.length

    const sheetRows = clientes.map((c) => ({
      id: c.id,
      nome: c.name,
      cpf: c.cpf,
      email: c.email,
      telefone: c.phone,
      whatsapp: c.whatsapp,
      status: c.status,
      cidade: c.city,
      uf: c.state,
      endereco: c.address,
      nascimento: c.birth_date,
      observacoes: c.notes,
      criado_em: c.created_at,
    }))

    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.json_to_sheet(sheetRows)
    XLSX.utils.book_append_sheet(wb, ws, 'Clientes')
    const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer
    zip.file('clientes.xlsx', xlsxBuf)

    // CSV espelho
    const csv = XLSX.utils.sheet_to_csv(ws)
    zip.file('clientes.csv', csv)

    // ---- Anexos (armazenamento_arquivos) ----
    const clientIds = new Set(clientes.map((c) => c.id))
    let anexosQuery = admin
      .from('armazenamento_arquivos')
      .select('id, bucket, path, nome, client_id, lawyer_id')
      .eq('office_id', escopo.officeId)
      .is('deleted_at', null)
      .limit(3000)

    if (!escopo.isOwner) {
      anexosQuery = anexosQuery.eq('lawyer_id', escopo.lawyerId)
    }

    const { data: anexosRaw, error: anxErr } = await anexosQuery
    if (anxErr) {
      if (!/does not exist|schema cache|Could not find/i.test(anxErr.message)) {
        resumo.falhas?.push(`anexos: ${anxErr.message}`)
      }
    } else {
      for (const a of asRows<AnexoRow[]>(anexosRaw || [])) {
        if (
          a.client_id &&
          clientIds.size > 0 &&
          !escopo.isOwner &&
          !escopo.verTodosClientes &&
          !clientIds.has(a.client_id)
        ) {
          continue
        }
        const bucket = a.bucket || BUCKET_ARMAZENAMENTO || BUCKET_ANEXOS
        const buf = await baixarStorage(admin, bucket, a.path)
        if (!buf) {
          resumo.falhas?.push(`anexo ${a.id}: download falhou`)
          continue
        }
        const nome = slugArquivo(a.nome || a.path.split('/').pop() || a.id, 'anexo')
        zip.file(`anexos/${nome}`, buf)
        resumo.anexos += 1
      }
    }

    zip.file(
      'README.txt',
      [
        'Exportação Marple — Exportar tudo',
        `Gerado em: ${agora.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`,
        `Escopo: ${escopo.escopo}`,
        '',
        `Petições: ${resumo.peticoes}`,
        `Contratos: ${resumo.contratos}`,
        `Modelos: ${resumo.modelos}`,
        `Clientes: ${resumo.clientes}`,
        `Anexos: ${resumo.anexos}`,
        '',
        `O link de download expira em ${EXPORT_LINK_DIAS} dias.`,
      ].join('\n'),
    )

    const out = zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' })
    const storagePath = `${escopo.officeId}/${solicitacaoId}.zip`
    const { error: upErr } = await admin.storage
      .from(BUCKET_EXPORTACOES)
      .upload(storagePath, out, {
        contentType: 'application/zip',
        upsert: true,
      })

    if (upErr) {
      await atualizarSolicitacao(admin, solicitacaoId, {
        status: 'erro',
        erro_mensagem: upErr.message,
        finished_at: new Date().toISOString(),
        itens_resumo: resumo,
      })
      return { ok: false, error: upErr.message }
    }

    const expira = new Date(
      agora.getTime() + EXPORT_LINK_SEGUNDOS * 1000,
    ).toISOString()

    await atualizarSolicitacao(admin, solicitacaoId, {
      status: 'pronto',
      storage_bucket: BUCKET_EXPORTACOES,
      storage_path: storagePath,
      tamanho_bytes: out.length,
      itens_resumo: resumo,
      link_expira_em: expira,
      finished_at: new Date().toISOString(),
      erro_mensagem: null,
    })

    await notificarExportPronto(admin, {
      lawyerId: escopo.lawyerId,
      officeId: escopo.officeId,
      solicitacaoId,
      resumo,
      expira,
    })

    return { ok: true }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro_exportacao'
    await atualizarSolicitacao(admin, solicitacaoId, {
      status: 'erro',
      erro_mensagem: msg,
      finished_at: new Date().toISOString(),
      itens_resumo: resumo,
    })
    return { ok: false, error: msg }
  }
}

async function notificarExportPronto(
  admin: SupabaseClient,
  opts: {
    lawyerId: string
    officeId: string
    solicitacaoId: string
    resumo: ExportItensResumo
    expira: string
  },
) {
  const linkApp = `${appBaseUrl()}/configuracoes?tab=privacidade&export=${opts.solicitacaoId}`
  const { data: signed } = await admin.storage
    .from(BUCKET_EXPORTACOES)
    .createSignedUrl(
      `${opts.officeId}/${opts.solicitacaoId}.zip`,
      EXPORT_LINK_SEGUNDOS,
    )

  const urlDownload = signed?.signedUrl || linkApp
  const expiraBr = new Date(opts.expira).toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
  })

  await criarNotificacoes(admin, {
    userIds: [opts.lawyerId],
    titulo: 'Exportação pronta — baixe seu arquivo',
    tipo: NOTIF_TIPO.success,
    corpo: `Seu zip está pronto (petições ${opts.resumo.peticoes}, contratos ${opts.resumo.contratos}, modelos ${opts.resumo.modelos}, clientes ${opts.resumo.clientes}, anexos ${opts.resumo.anexos}). Link válido até ${expiraBr}.`,
    officeId: opts.officeId,
    categoria: 'sistema',
    link: linkApp,
    refId: opts.solicitacaoId,
    meta: {
      tipo: 'exportacao_pronta',
      solicitacao_id: opts.solicitacaoId,
      download_url: urlDownload,
    },
  })

  const { data: lawyer } = await admin
    .from('lawyers')
    .select('email, name')
    .eq('id', opts.lawyerId)
    .maybeSingle()

  let emailOk = false
  if (lawyer?.email) {
    emailOk = await enviarEmailExportPronto({
      email: lawyer.email,
      nome: String(lawyer.name || ''),
      url: urlDownload,
      expiraBr,
      resumo: opts.resumo,
    })
  }

  await atualizarSolicitacao(admin, opts.solicitacaoId, {
    notificado_em: new Date().toISOString(),
    email_enviado_em: emailOk ? new Date().toISOString() : null,
  })
}

async function enviarEmailExportPronto(opts: {
  email: string
  nome: string
  url: string
  expiraBr: string
  resumo: ExportItensResumo
}): Promise<boolean> {
  const key = process.env.RESEND_API_KEY
  if (!key) return false
  try {
    const { Resend } = await import('resend')
    const { logResendError, RESEND_REPLY_TO, resendFromEmail } = await import(
      '@/lib/resend-from'
    )
    const resend = new Resend(key)
    const { error } = await resend.emails.send({
      from: resendFromEmail(),
      to: opts.email,
      replyTo: RESEND_REPLY_TO,
      subject: 'Marple — sua exportação está pronta',
      html: `
        <p>Olá${opts.nome ? `, ${opts.nome}` : ''},</p>
        <p>A exportação completa dos seus dados está pronta.</p>
        <ul>
          <li>Petições: ${opts.resumo.peticoes}</li>
          <li>Contratos: ${opts.resumo.contratos}</li>
          <li>Modelos: ${opts.resumo.modelos}</li>
          <li>Clientes: ${opts.resumo.clientes}</li>
          <li>Anexos: ${opts.resumo.anexos}</li>
        </ul>
        <p><a href="${opts.url}">Baixar arquivo ZIP</a></p>
        <p>O link expira em <strong>${opts.expiraBr}</strong> (${EXPORT_LINK_DIAS} dias).</p>
        <p style="color:#888;font-size:12px">Marple · privacidade@marple.com.br</p>
      `,
    })
    if (error) {
      logResendError('exportacao/pronta', error)
      return false
    }
    return true
  } catch (e) {
    console.warn(
      '[exportacao/email]',
      e instanceof Error ? e.message : e,
    )
    return false
  }
}

/** Gera URL assinada para uma solicitação pronta (respeita expiração). */
export async function urlAssinadaExportacao(
  admin: SupabaseClient,
  row: {
    status: string
    storage_bucket: string | null
    storage_path: string | null
    link_expira_em: string | null
  },
): Promise<{ url: string | null; expirado: boolean; error?: string }> {
  if (row.status !== 'pronto' || !row.storage_path) {
    return { url: null, expirado: false, error: 'Exportação não está pronta' }
  }
  if (row.link_expira_em && new Date(row.link_expira_em).getTime() < Date.now()) {
    return { url: null, expirado: true, error: 'Link expirado' }
  }
  const restante = row.link_expira_em
    ? Math.max(
        60,
        Math.floor(
          (new Date(row.link_expira_em).getTime() - Date.now()) / 1000,
        ),
      )
    : EXPORT_LINK_SEGUNDOS
  const { data, error } = await admin.storage
    .from(row.storage_bucket || BUCKET_EXPORTACOES)
    .createSignedUrl(row.storage_path, Math.min(restante, EXPORT_LINK_SEGUNDOS))
  if (error) return { url: null, expirado: false, error: error.message }
  return { url: data?.signedUrl || null, expirado: false }
}
