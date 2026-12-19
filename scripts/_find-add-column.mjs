#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name === '_arquivo_nao_rodar') continue
      walk(p, acc)
    } else if (e.name.endsWith('.sql') && !e.name.startsWith('_COPIAR')) acc.push(p)
  }
  return acc
}

const files = walk('supabase/migrations')
const candidates = [
  'artigos.destino_publicacao',
  'jurisprudencias.chave_externa',
  'jurisprudencias.importado_em',
  'jurisprudencias.origem',
  'jurisprudencias.url_original',
  'newsletter_subscribers.client_id',
  'newsletter_subscribers.segmento',
  'newsletter_subscribers.tags',
  'documents.chave_modelo',
  'documents.preenchido_sem_ia',
  'documents.modelo_pronto_id',
  'documents.familia',
  'documents.honorarios',
  'documents.origem',
  'documents.tribunal',
  'documents.numero',
  'documents.cpf',
  'documents.codigo',
  'documents.name',
  'base_juridica_itens.fonte',
  'base_juridica_itens.monitor',
  'cnis_extracoes.competencias',
  'cnis_extracoes.tempo',
  'conteudo_aula_progresso.ordem',
  'conteudo_versoes.texto_preview',
  'document_anexos.secao',
  'fontes_monitoradas.historico',
  'notifications.avisado',
  'office_members.joined_at',
  'payments.provider',
  'prazos.descartado',
  'prazos.status',
  'revisao_conteudo.erros',
  'support_tickets.lawyer_email',
  'support_tickets.lawyer_name',
  'support_tickets.priority',
  'support_tickets.title',
  'checkout_pagamentos.docs_limit',
  'checkout_pagamentos.order_nsu',
  'checkout_pagamentos.plan',
  'checkout_pagamentos.renovacao',
  'ia_conversations.acionado_por',
  'ia_conversations.client_nome',
  'ia_conversations.documentos',
  'ia_conversations.falhas',
  'ia_conversations.origem',
  'ia_conversations.resumo',
  'indicacoes.indicado_por_id',
  'lawyers.uf',
  'lawyers.tipo',
  'lawyers.plano',
  'lawyers.role_id',
  'lawyers.is_principal',
  'lawyers.metadata',
  'lawyers.numero',
  'modelos_pessoais_revisao_itens.modelo_id',
  'modelos_pessoais_revisao_itens.updated_at',
  'office_roles.edit_office',
  'office_roles.invite_members',
  'office_roles.view_all_clients',
  'office_roles.access_controladoria',
  'office_roles.access_financeiro',
  'office_roles.create_assign_tasks',
  'office_roles.generate_contracts',
  'office_roles.generate_petitions',
  'office_roles.move_clients',
  'office_roles.view_all_tasks',
  'peticao_ab_sessoes.codigo',
  'peticao_ab_sessoes.rotulo',
  'peticao_regressao_runs.ativo',
  'peticao_regressao_runs.codigo',
  'whatsapp_mensagens.raw',
  'whatsapp_mensagens.type',
  'whatsapp_conversas.wamid',
  'whatsapp_conversas.corpo',
  'email_lembretes.destinatario_id',
  'email_lembretes.envio_id',
  'assinaturas.cancel_at_period_end',
  'assinaturas.periodo_pago_ate',
  'assinaturas.link',
  'lawyers.user_id',
  'clients.title',
  'clients.content',
  'offices.lawyer_id',
  'offices.role',
]

const hits = {}
for (const f of files) {
  const txt = fs.readFileSync(f, 'utf8')
  const base = path.basename(f)
  for (const c of candidates) {
    const [table, col] = c.split('.')
    const hasAlter = new RegExp(`alter\\s+table\\s+(?:public\\.)?${table}\\b`, 'i').test(txt)
    const hasAdd = new RegExp(`add\\s+column\\s+(?:if\\s+not\\s+exists\\s+)?${col}\\b`, 'i').test(txt)
    // create table with column
    const createRe = new RegExp(
      `create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?(?:public\\.)?${table}\\b[\\s\\S]{0,4000}?\\b${col}\\b`,
      'i',
    )
    if ((hasAlter && hasAdd) || createRe.test(txt)) {
      if (!hits[c]) hits[c] = []
      if (!hits[c].includes(base)) hits[c].push(base)
    }
  }
}

const found = Object.keys(hits).sort()
console.log('FOUND', found.length)
for (const c of found) {
  const sorted = hits[c].sort()
  console.log(`${c} <= ${sorted[sorted.length - 1]}`)
}
console.log('---NO_MIGRATION_DEF---')
console.log(candidates.filter((c) => !hits[c]).join('\n'))
