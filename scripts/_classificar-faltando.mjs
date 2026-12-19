#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

const tablesMissing = new Set([
  'aprovacoes_cliente',
  'base_juridica_parametros',
  'document_avaliacoes',
  'ia_memoria',
  'jurisprudencia_uso',
  'newsletter_envios_destinatarios',
  'newsletter_eventos',
  'rascunhos_peca',
])

// tabela provas = FP (é bucket)
const truncCols = new Set([
  'inculos',
  'ompetencias',
  'ota',
  'torage',
  'egistro',
  'a',
  'r',
  'd',
  'nexos',
  'recho',
])

const cols = `
artigos.destino_publicacao
assinaturas.cancel_at_period_end
assinaturas.cancelado_em
assinaturas.indicacao_bonus_meses
assinaturas.lembrete_0_em
assinaturas.lembrete_d3_em
assinaturas.lembrete_d5_em
assinaturas.link
assinaturas.periodo_pago_ate
assinaturas.ultima_falha_asaas
assinaturas.ultima_falha_em
assinaturas.ultima_recompensa_indicacao
assinaturas.ultima_renovacao_asaas
audit_logs.agent_type
audit_logs.alvo_usuario_id
audit_logs.conversa_id
audit_logs.fontes
audit_logs.mensagens
audit_logs.office_id
audit_logs.papel
audit_logs.regra_ids
audit_logs.tipo
base_juridica_itens.fonte
base_juridica_itens.monitor
base_juridica_itens.recho
chat_messages.nexos
checkout_pagamentos.d
checkout_pagamentos.docs_limit
checkout_pagamentos.order_nsu
checkout_pagamentos.plan
checkout_pagamentos.renovacao
clients.agent_type
clients.client_id
clients.client_ids
clients.client_name
clients.cliente
clients.cliente_id
clients.clientes
clients.content
clients.created_count
clients.error_count
clients.head
clients.obs
clients.peticoes
clients.skipped_count
clients.tarefas
clients.title
clients.tribunal
clients.updated_count
cnis_extracoes.competencias
cnis_extracoes.inculos
cnis_extracoes.ompetencias
cnis_extracoes.tempo
conteudo_aula_progresso.ordem
conteudo_versoes.texto_preview
cota_pacotes.ota
cota_uso.ota
document_anexos.r
document_anexos.secao
documents.chave_modelo
documents.cliente_id
documents.codigo
documents.cpf
documents.doc
documents.documentos
documents.familia
documents.head
documents.honorarios
documents.mensagem
documents.message
documents.modelo_pronto_id
documents.name
documents.numero
documents.origem
documents.portal
documents.preenchido_sem_ia
documents.tribunal
email_lembretes.destinatario_id
email_lembretes.envio_id
email_lembretes.lawyer_id
email_lembretes.office_id
email_lembretes.resend_event_id
email_lembretes.subscriber_id
fontes_monitoradas.head
fontes_monitoradas.historico
ia_conversations.a
ia_conversations.acionado_por
ia_conversations.client_nome
ia_conversations.documentos
ia_conversations.egistro
ia_conversations.falhas
ia_conversations.origem
ia_conversations.resumo
ia_conversations.torage
ia_custo_alertas.global
ia_custo_alertas.office
indicacoes.head
indicacoes.indicado_por_id
jurisprudencias.chave_externa
jurisprudencias.importado_em
jurisprudencias.light
jurisprudencias.origem
jurisprudencias.url_original
lawyers.cancel_at_period_end
lawyers.cancelado_em
lawyers.comentario
lawyers.enviado_em
lawyers.etapa
lawyers.head
lawyers.is_principal
lawyers.lawyer_id
lawyers.metadata
lawyers.numero
lawyers.plano
lawyers.role_id
lawyers.tipo
lawyers.uf
lawyers.user_id
lgpd_exclusoes_log.a
lgpd_exclusoes_log.documentos
lgpd_exclusoes_log.egistro
lgpd_exclusoes_log.falhas
lgpd_exclusoes_log.torage
modelos_pessoais_revisao_itens.modelo_id
modelos_pessoais_revisao_itens.updated_at
monitor_itens.head
newsletter_subscribers.client_id
newsletter_subscribers.segmento
newsletter_subscribers.tags
notifications.avisado
notifications.head
office_members.head
office_members.joined_at
office_roles.access_controladoria
office_roles.access_financeiro
office_roles.create_assign_tasks
office_roles.edit_office
office_roles.generate_contracts
office_roles.generate_petitions
office_roles.invite_members
office_roles.move_clients
office_roles.view_all_clients
office_roles.view_all_tasks
offices.lawyer_id
offices.office_id
offices.out
offices.role
offices.role_id
payments.provider
peticao_ab_sessoes.codigo
peticao_ab_sessoes.rotulo
peticao_ab_sessoes.sessoes
peticao_regressao_runs.ativo
peticao_regressao_runs.codigo
peticao_regressao_runs.notas
peticao_regressao_runs.ordem
peticao_regressao_runs.titulo
peticao_regressao_runs.validado_por_fernando
portal_checklist_itens.head
portal_etapas.head
prazos.descartado
prazos.head
prazos.status
processos_alertas_enviados.head
revisao_conteudo.erros
support_tickets.lawyer_email
support_tickets.lawyer_name
support_tickets.priority
support_tickets.title
tasks.head
whatsapp_conversas.conversa_id
whatsapp_conversas.corpo
whatsapp_conversas.direcao
whatsapp_conversas.raw
whatsapp_conversas.status
whatsapp_conversas.status_em
whatsapp_conversas.type
whatsapp_conversas.wamid
whatsapp_mensagens.erro_raw
whatsapp_mensagens.raw
whatsapp_mensagens.type
aprovacoes_cliente.office_id
`
  .trim()
  .split(/\n/)
  .filter(Boolean)

// Also columns under missing tables (covered by CREATE TABLE) — not separate ADDs
const underMissing = `
aprovacoes_cliente.accepted_at,aprovacoes_cliente.accepted_ip,aprovacoes_cliente.accepted_ua,aprovacoes_cliente.client_id,aprovacoes_cliente.created_at,aprovacoes_cliente.declined_at,aprovacoes_cliente.expires_at,aprovacoes_cliente.id,aprovacoes_cliente.revoked_at,aprovacoes_cliente.snapshot,aprovacoes_cliente.status,aprovacoes_cliente.token_hash,base_juridica_parametros.chave,base_juridica_parametros.id,base_juridica_parametros.sexo,base_juridica_parametros.status,base_juridica_parametros.valor_numerico,base_juridica_parametros.vigencia_fim,base_juridica_parametros.vigencia_inicio,document_avaliacoes.agent_type,document_avaliacoes.created_at,document_avaliacoes.document_id,document_avaliacoes.forca_geral,document_avaliacoes.id,document_avaliacoes.lawyer_id,document_avaliacoes.modo,document_avaliacoes.nota_geral,document_avaliacoes.office_id,document_avaliacoes.payload,document_avaliacoes.sugestoes_aplicadas,document_avaliacoes.sugestoes_ignoradas,document_avaliacoes.versao_hash,ia_memoria.beneficio,ia_memoria.compartilhado,ia_memoria.conteudo,ia_memoria.fonte_modelo_id,ia_memoria.id,ia_memoria.lawyer_id,ia_memoria.meta,ia_memoria.office_id,ia_memoria.origem,ia_memoria.tipo,ia_memoria.tipo_peca,ia_memoria.updated_at,ia_memoria.usos_count,jurisprudencia_uso.client_id,jurisprudencia_uso.created_at,jurisprudencia_uso.id,jurisprudencia_uso.jurisprudencia_id,jurisprudencia_uso.lawyer_id,jurisprudencia_uso.nota,jurisprudencia_uso.office_id,newsletter_envios_destinatarios.email,newsletter_envios_destinatarios.envio_id,newsletter_envios_destinatarios.id,newsletter_envios_destinatarios.lawyer_id,newsletter_envios_destinatarios.office_id,newsletter_envios_destinatarios.resend_email_id,newsletter_envios_destinatarios.subscriber_id,newsletter_eventos.destinatario_id,newsletter_eventos.envio_id,newsletter_eventos.id,newsletter_eventos.lawyer_id,newsletter_eventos.office_id,newsletter_eventos.resend_event_id,newsletter_eventos.subscriber_id,newsletter_eventos.tipo,rascunhos_peca.campos_faltando,rascunhos_peca.dados,rascunhos_peca.id,rascunhos_peca.office_id,rascunhos_peca.tipo_peca,rascunhos_peca.titulo,rascunhos_peca.updated_at,rascunhos_peca.user_id
`
  .split(',')
  .map((s) => s.trim())

const head = []
const trunc = []
const toVerify = []

for (const c of cols) {
  const [t, col] = c.split('.')
  if (col === 'head') {
    head.push(c)
    continue
  }
  if (truncCols.has(col) || col.length <= 1) {
    trunc.push(c)
    continue
  }
  toVerify.push(c)
}

function rgFiles(pattern) {
  try {
    const out = execSync(
      `rg -l --glob "*.ts" --glob "*.tsx" -F "${pattern.replace(/"/g, '\\"')}" app lib components`,
      { encoding: 'utf8', cwd: process.cwd() },
    )
    return out.trim().split(/\n/).filter(Boolean)
  } catch {
    return []
  }
}

function rgMigration(colName) {
  try {
    const out = execSync(
      `rg -l --glob "*.sql" -i "add column.*\\\\b${colName}\\\\b|\\\\b${colName}\\\\b" supabase/migrations`,
      { encoding: 'utf8', cwd: process.cwd() },
    )
    return out
      .trim()
      .split(/\n/)
      .filter(Boolean)
      .filter((f) => !f.includes('_arquivo_nao_rodar') && !path.basename(f).startsWith('_COPIAR'))
      .sort()
  } catch {
    return []
  }
}

const results = []
for (const c of toVerify) {
  const [table, col] = c.split('.')
  // Look for .from('table') near usage — simple heuristic: files with both from('table') and col as string
  const filesFrom = rgFiles(`.from('${table}')`).concat(rgFiles(`.from("${table}")`))
  const filesCol = rgFiles(`'${col}'`).concat(rgFiles(`"${col}"`)).concat(rgFiles(`${col}:`))
  const overlap = filesFrom.filter((f) => filesCol.includes(f))
  const migs = rgMigration(col)
  results.push({
    col: c,
    table,
    column: col,
    fromFiles: filesFrom.length,
    overlapFiles: overlap.slice(0, 5),
    overlapCount: overlap.length,
    migrations: migs.slice(-3),
    likelyReal: overlap.length > 0 && migs.length > 0,
    inMigrationOnly: overlap.length === 0 && migs.length > 0,
    nowhere: overlap.length === 0 && migs.length === 0,
  })
}

const out = {
  head,
  trunc,
  underMissingTable: underMissing,
  falseTableProvas: true,
  falseIndexVinculoIdx: 'JSON field in cnis tipos, not PG index',
  toVerify: results,
  likelyReal: results.filter((r) => r.likelyReal),
  inMigrationOnly: results.filter((r) => r.inMigrationOnly),
  nowhere: results.filter((r) => r.nowhere),
}

fs.mkdirSync('.tmp_schema_scan', { recursive: true })
fs.writeFileSync('.tmp_schema_scan/classificar.json', JSON.stringify(out, null, 2))
console.log(
  JSON.stringify(
    {
      head: head.length,
      trunc: trunc.length,
      underMissing: underMissing.length,
      toVerify: toVerify.length,
      likelyReal: out.likelyReal.map((r) => r.col),
      inMigrationOnly: out.inMigrationOnly.map((r) => r.col),
      nowhere: out.nowhere.map((r) => r.col),
    },
    null,
    2,
  ),
)
