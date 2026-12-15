import { asDbPatch } from '@/lib/supabase/as-db-patch'
import { cpfDigitos } from '@/lib/clientes-cpf'
import { buscarClientePorCpfNoEscritorio } from '@/lib/clientes-mesclar'
import { juntarEnderecoLegado } from '@/lib/formatar-endereco'
import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import type { LinhaImportCliente } from '@/lib/clientes-import/tipos'
import { validarLinhaImport } from '@/lib/clientes-import/validate'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

type Body = {
  officeId?: string
  source?: string
  fileName?: string | null
  filePath?: string | null
  mapping?: Record<string, string>
  linhas?: LinhaImportCliente[]
}

function payloadDeLinha(
  linha: LinhaImportCliente,
  userId: string,
  officeId: string,
  importId: string,
) {
  const address =
    linha.address ||
    juntarEnderecoLegado({
      rua: linha.rua,
      numero: linha.numero,
      bairro: linha.bairro,
    })
  const payload: Record<string, unknown> = {
    lawyer_id: userId,
    office_id: officeId,
    import_id: importId,
    name: linha.name.trim(),
    cpf: cpfDigitos(linha.cpf),
    phone: linha.phone || linha.whatsapp || '',
    whatsapp: linha.whatsapp || linha.phone || '',
    email: linha.email || '',
    birth_date: linha.birth_date || null,
    profession: linha.profession || '',
    zone: linha.zone || null,
    cep: linha.cep || '',
    city: linha.city || '',
    state: linha.state || '',
    rua: linha.rua || null,
    numero: linha.numero || null,
    bairro: linha.bairro || null,
    address: address || '',
    notes: linha.notes || '',
    rg: linha.rg || null,
    sexo: linha.sexo || null,
    status: 'active',
  }
  return payload
}

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })
    if (!contexto.acesso.acessoTotal) {
      return Response.json(
        { error: 'Sem permissão para criar clientes neste escritório.' },
        { status: 403 },
      )
    }

    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(ip, 10, 60_000)) {
      return Response.json({ error: 'Muitas requisições. Tente em 1 minuto.' }, { status: 429 })
    }

    const body = (await req.json()) as Body
    const officeId = String(body.officeId || contexto.acesso.officeId || '').trim()
    if (!officeId) {
      return Response.json({ error: 'office_id_obrigatorio' }, { status: 400 })
    }
    if (contexto.acesso.officeId && contexto.acesso.officeId !== officeId) {
      // Permite se for o escritório do token; caso contrário exige acesso total já checado
    }

    const linhasRaw = Array.isArray(body.linhas) ? body.linhas : []
    if (!linhasRaw.length) {
      return Response.json({ error: 'Nenhuma linha para importar.' }, { status: 400 })
    }
    if (linhasRaw.length > 500) {
      return Response.json({ error: 'Máximo de 500 linhas por importação.' }, { status: 400 })
    }

    const { sessao } = contexto
    const userId = sessao.user.id

    // Flag de plano já existente (importacaoMassa) — antes só no catálogo.
    {
      const { obterPlanoEfetivoDoUsuario, limitesDoPlano } = await import(
        '@/lib/planos/limites'
      )
      const { respostaPlanLimiteAtingido } = await import(
        '@/lib/planos/plan-limite.server'
      )
      const { tryCreateAdminClient } = await import('@/lib/supabase/admin')
      const efetivo = await obterPlanoEfetivoDoUsuario({
        userId,
        officeId,
      })
      if (!limitesDoPlano(efetivo.planId).importacaoMassa) {
        return respostaPlanLimiteAtingido({
          body: {
            recurso: 'importacoes',
            planoAtual: efetivo.planId,
            usado: 1,
            limite: 0,
            userId,
            officeId,
            supabase: tryCreateAdminClient(),
            escopo: 'escritorio',
            renova_em: null,
            message:
              'Importação em massa disponível a partir do plano Médio.',
          },
          userId,
          officeId,
          distinctId: userId,
        })
      }
    }
    const source = String(body.source || 'csv').slice(0, 20)

    const { data: imp, error: impErr } = await sessao.supabase
      .from('client_imports')
      .insert({
        office_id: officeId,
        imported_by: userId,
        source,
        file_name: body.fileName || null,
        file_path: body.filePath || null,
        total_rows: linhasRaw.length,
        mapping: body.mapping || {},
        status: 'pending',
      })
      .select('id')
      .single()

    if (impErr || !imp?.id) {
      return Response.json(
        {
          error:
            impErr?.message ||
            'Não foi possível registrar a importação. Aplique a migration 20261225_anexos_e_client_imports.sql.',
        },
        { status: 500 },
      )
    }

    const importId = imp.id as string
    let created = 0
    let updated = 0
    let skipped = 0
    let errors = 0
    const clientIds: string[] = []

    for (const raw of linhasRaw) {
      const linha = validarLinhaImport(raw)
      if (!linha.valido) {
        errors++
        continue
      }

      try {
        const existente = await buscarClientePorCpfNoEscritorio(sessao.supabase, {
          cpf: linha.cpf,
          officeId,
          lawyerId: userId,
        })

        if (existente) {
          const acao = linha.acaoDuplicado || 'pular'
          if (acao === 'pular') {
            skipped++
            continue
          }
          if (acao === 'atualizar') {
            const payload = payloadDeLinha(linha, userId, officeId, importId)
            delete payload.lawyer_id
            delete payload.cpf
            const { error } = await sessao.supabase
              .from('clients')
              .update(asDbPatch<'clients'>(payload as Record<string, unknown>) as never)
              .eq('id', existente.id)
            if (error) {
              errors++
              continue
            }
            updated++
            clientIds.push(existente.id)
            continue
          }
          if (acao === 'mesclar') {
            // Atualiza o existente e marca como da importação
            const payload = payloadDeLinha(linha, userId, officeId, importId)
            delete payload.lawyer_id
            delete payload.cpf
            await sessao.supabase.from('clients').update(asDbPatch<'clients'>(payload as Record<string, unknown>) as never).eq('id', existente.id)
            updated++
            clientIds.push(existente.id)
            continue
          }
          skipped++
          continue
        }

        const payload = payloadDeLinha(linha, userId, officeId, importId)
        const { data: novo, error } = await sessao.supabase
          .from('clients')
          .insert(payload)
          .select('id')
          .maybeSingle()

        if (error) {
          if (/unique|duplicate/i.test(error.message)) {
            skipped++
            continue
          }
          errors++
          continue
        }
        if (novo?.id) {
          created++
          clientIds.push(novo.id)
        }
      } catch {
        errors++
      }
    }

    await sessao.supabase
      .from('client_imports')
      .update({
        created_count: created,
        updated_count: updated,
        skipped_count: skipped,
        error_count: errors,
        client_ids: clientIds,
        status: errors && !created && !updated ? 'partial' : 'completed',
      })
      .eq('id', importId)

    const mensagem = `${created} cadastrados, ${updated} atualizados, ${skipped} pulados, ${errors} com erro`

    return Response.json({
      importId,
      created,
      updated,
      skipped,
      errors,
      clientIds,
      mensagem,
    })
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'erro_interno' },
      { status: 500 },
    )
  }
}
