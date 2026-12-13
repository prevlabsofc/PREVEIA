/**
 * Seed do cliente fictício "Maria Exemplo" para contas novas (PROMPT Y).
 * Dados 100% inventados — nunca usar dados reais.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

/**
 * Identificador claramente fictício (não é CPF de pessoa).
 * Aceito só para clientes com `is_exemplo = true` — ver `ehCpfExemploFicticio`.
 * Contas já existentes com o CPF antigo não são alteradas sem migration.
 */
export const CPF_CLIENTE_EXEMPLO = '00000000000'

/** CPF antigo do seed (antes da troca) — só para reconhecimento, não para novos seeds. */
export const CPF_CLIENTE_EXEMPLO_LEGADO = '39053344705'

/** True se o valor é o identificador fictício do cliente de exemplo. */
export function ehCpfExemploFicticio(cpf: string | null | undefined): boolean {
  const d = String(cpf || '').replace(/\D/g, '')
  return d === CPF_CLIENTE_EXEMPLO || d === CPF_CLIENTE_EXEMPLO_LEGADO
}

export const NOME_CLIENTE_EXEMPLO = 'Maria Exemplo (cliente fictícia)'

type Sb = SupabaseClient<Database>

/**
 * Cria (idempotente) o cliente de exemplo + 2 documentos fictícios.
 * Não incrementa cotas nem registra armazenamento.
 */
export async function garantirClienteExemplo(
  // Aceita client tipado ou o client “largo” usado no onboarding.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, 'public', any> | Sb,
  opts: { lawyerId: string; officeId: string | null },
): Promise<{ clientId: string | null; error: string | null }> {
  const db = supabase as Sb
  const { lawyerId, officeId } = opts
  if (!lawyerId) return { clientId: null, error: 'lawyerId ausente' }

  // Já existe neste escritório / advogado?
  const existingQuery = officeId
    ? db
        .from('clients')
        .select('id')
        .eq('is_exemplo', true)
        .eq('office_id', officeId)
        .limit(1)
        .maybeSingle()
    : db
        .from('clients')
        .select('id')
        .eq('is_exemplo', true)
        .eq('lawyer_id', lawyerId)
        .limit(1)
        .maybeSingle()

  const { data: existente } = await existingQuery
  if (existente?.id) return { clientId: existente.id, error: null }

  const payload = {
    name: NOME_CLIENTE_EXEMPLO,
    cpf: CPF_CLIENTE_EXEMPLO,
    email: 'maria.exemplo@exemplo.marple.local',
    phone: '11999990000',
    whatsapp: '11999990000',
    birth_date: '1965-03-15',
    profession: 'Costureira (fictícia)',
    city: 'Campinas',
    state: 'SP',
    cep: '13010000',
    rua: 'Rua das Flores',
    numero: '100',
    bairro: 'Centro',
    zone: 'urban',
    sexo: 'feminino',
    notes:
      'CLIENTE FICTÍCIO DE EXEMPLO — dados inventados para demonstração. Não é uma pessoa real.',
    observacoes_relevantes:
      'Caso fictício de aposentadoria por idade urbana (exemplo Marple).',
    status: 'active',
    lawyer_id: lawyerId,
    office_id: officeId,
    is_exemplo: true,
  }

  const { data: client, error } = await db
    .from('clients')
    .insert(payload)
    .select('id')
    .maybeSingle()

  if (error || !client?.id) {
    // Coluna is_exemplo ainda não existe no banco — tenta sem a flag
    if (error && /is_exemplo|schema cache|Could not find/i.test(error.message)) {
      const { is_exemplo: _i, ...semFlag } = payload
      const retry = await db
        .from('clients')
        .insert(semFlag)
        .select('id')
        .maybeSingle()
      if (retry.error || !retry.data?.id) {
        return {
          clientId: null,
          error: retry.error?.message || error.message,
        }
      }
      await seedDocumentosExemplo(db, {
        lawyerId,
        officeId,
        clientId: retry.data.id,
        comFlag: false,
      })
      return { clientId: retry.data.id, error: null }
    }
    return { clientId: null, error: error?.message || 'falha ao criar exemplo' }
  }

  await seedDocumentosExemplo(db, {
    lawyerId,
    officeId,
    clientId: client.id,
    comFlag: true,
  })

  return { clientId: client.id, error: null }
}

async function seedDocumentosExemplo(
  supabase: Sb,
  opts: {
    lawyerId: string
    officeId: string | null
    clientId: string
    comFlag: boolean
  },
) {
  const docs = [
    {
      title: '[Exemplo] Petição inicial — aposentadoria por idade',
      content: `DOCUMENTO FICTÍCIO DE EXEMPLO

Excelentíssimo(a) Senhor(a) Doutor(a) Juiz(a) Federal,

MARIA EXEMPLO (cliente fictícia), brasileira, costureira, inscrita no CPF fictício 000.000.000-00, residente em Campinas/SP, por intermédio de seu advogado, vem respeitosamente ajuizar

AÇÃO PREVIDENCIÁRIA DE APOSENTADORIA POR IDADE

em face do INSTITUTO NACIONAL DO SEGURO SOCIAL — INSS, pelos fatos e fundamentos a seguir (texto ilustrativo — não usar em produção).

I — DOS FATOS
A autora completou a idade mínima e possui tempo de contribuição fictício suficiente para a concessão do benefício.

II — DO DIREITO
Aplicam-se os arts. 48 e seguintes da Lei 8.213/91 (exemplo didático).

III — DOS PEDIDOS
Requer a concessão do benefício de aposentadoria por idade desde a DER fictícia.

Termos em que pede deferimento.
Campinas/SP, data fictícia.`,
      agent_type: 'peticao',
      pasta: 'Exemplos',
    },
    {
      title: '[Exemplo] Resumo do caso — Maria Exemplo',
      content: `RESUMO FICTÍCIO DO CASO

Cliente: Maria Exemplo (cliente fictícia)
Benefício pretendido: Aposentadoria por idade urbana
DER fictícia: 01/01/2024
Observação: Este documento existe apenas para demonstrar a ficha do cliente no Marple. Pode ser apagado a qualquer momento pelo botão "Apagar exemplo".`,
      agent_type: 'nota',
      pasta: 'Exemplos',
    },
  ]

  for (const d of docs) {
    const row = {
      lawyer_id: opts.lawyerId,
      office_id: opts.officeId,
      client_id: opts.clientId,
      client_name: NOME_CLIENTE_EXEMPLO,
      title: d.title,
      content: d.content,
      agent_type: d.agent_type,
      pasta: d.pasta,
      status: 'draft',
      ...(opts.comFlag ? { is_exemplo: true } : {}),
    }
    await supabase.from('documents').insert(row)
  }
}

/** Remove cliente de exemplo + documentos associados. */
export async function apagarClienteExemplo(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, 'public', any> | Sb,
  opts: { clientId: string; lawyerId: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = supabase as Sb
  const { data: client, error: cErr } = await db
    .from('clients')
    .select('id, lawyer_id, office_id, is_exemplo, name')
    .eq('id', opts.clientId)
    .maybeSingle()

  if (cErr) return { ok: false, error: cErr.message }
  if (!client) return { ok: false, error: 'Cliente não encontrado' }

  const isExemplo =
    client.is_exemplo === true ||
    (typeof client.name === 'string' &&
      /maria exemplo/i.test(client.name) &&
      /fictíc/i.test(client.name))

  if (!isExemplo) {
    return { ok: false, error: 'Só é possível apagar clientes marcados como exemplo.' }
  }

  await db.from('documents').delete().eq('client_id', opts.clientId)
  const { error: delErr } = await db.from('clients').delete().eq('id', opts.clientId)

  if (delErr) return { ok: false, error: delErr.message }
  return { ok: true }
}
