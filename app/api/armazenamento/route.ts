/**
 * GET — resumo de uso + listas (maiores / antigos / lixeira) + memória.
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  listarArquivos,
  obterUsoArmazenamento,
  obterCotaMensal,
  resolverEscopoArmazenamento,
  urlAssinadaTemporaria,
} from '@/lib/armazenamento/uso'
import { checarLimiteMemoriaAntesDeCriar } from '@/lib/armazenamento/memoria-limite'
import { formatarBytes } from '@/lib/armazenamento/format'
import { LIXEIRA_DIAS } from '@/lib/armazenamento/tipos'
import { registrarAcessoDocumentoSensivel } from '@/lib/lgpd/acesso'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { sessao } = contexto
  const userId = sessao.user.id
  const url = new URL(req.url)
  const clientId = url.searchParams.get('client_id')
  const vista = url.searchParams.get('vista') || 'resumo'

  const [uso, escopo, memoria] = await Promise.all([
    obterUsoArmazenamento(sessao.supabase, userId),
    resolverEscopoArmazenamento(sessao.supabase, userId),
    checarLimiteMemoriaAntesDeCriar(sessao.supabase, userId),
  ])

  const cota = await obterCotaMensal(sessao.supabase, escopo)

  if (vista === 'resumo') {
    const [maiores, antigos, lixeira] = await Promise.all([
      listarArquivos(sessao.supabase, {
        userId,
        ordem: 'maiores',
        clientId,
        limite: 20,
      }),
      listarArquivos(sessao.supabase, {
        userId,
        ordem: 'antigos',
        clientId,
        limite: 20,
      }),
      listarArquivos(sessao.supabase, {
        userId,
        lixeira: true,
        limite: 50,
      }),
    ])

    return Response.json({
      uso: {
        ...uso,
        usadoLabel: formatarBytes(uso.bytes_usados),
        limiteLabel: formatarBytes(uso.limite_bytes),
        detalhe: {
          pdf: {
            bytes: uso.bytes_pdf,
            label: formatarBytes(uso.bytes_pdf),
          },
          imagens: {
            bytes: uso.bytes_imagem,
            label: formatarBytes(uso.bytes_imagem),
          },
          documentos: {
            bytes: uso.bytes_documento,
            label: formatarBytes(uso.bytes_documento),
          },
          outros: {
            bytes: uso.bytes_outro,
            label: formatarBytes(uso.bytes_outro),
          },
        },
      },
      cotaMensal: cota,
      memoria: memoria.ok
        ? {
            cheia: false,
            usados: memoria.usados,
            limite: memoria.limite,
            aviso80: memoria.aviso80,
            aviso95: memoria.aviso95,
          }
        : {
            cheia: true,
            usados: memoria.usados,
            limite: memoria.limite,
            message: memoria.message,
            aviso80: true,
            aviso95: true,
          },
      maiores,
      antigos,
      lixeira,
      lixeiraDias: LIXEIRA_DIAS,
    })
  }

  if (vista === 'url' && url.searchParams.get('path')) {
    const path = String(url.searchParams.get('path'))
    const bucket = url.searchParams.get('bucket') || 'conversation-attachments'
    const signed = await urlAssinadaTemporaria(sessao.supabase, {
      bucket,
      path,
      expiresIn: 3600,
    })
    const nomeArquivo = url.searchParams.get('nome')
    const acao =
      url.searchParams.get('acao') === 'download' ? 'download' : 'visualizacao'
    await registrarAcessoDocumentoSensivel(sessao.supabase, {
      lawyerId: userId,
      officeId: contexto.acesso.officeId,
      clientId,
      storagePath: path,
      nomeArquivo,
      acao,
    })
    return Response.json({ url: signed })
  }

  return Response.json({ uso, cotaMensal: cota })
}
