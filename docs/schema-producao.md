# Schema de produção (confirmado)

> Consulte este arquivo **antes** de escrever queries Supabase.
> Fonte: fatos confirmados em produção + migrations em `supabase/migrations/`.
> **Não invente colunas.** A tabela `profiles` **não existe**.

## Regras críticas

| Errado | Correto |
|--------|---------|
| `profiles` / `profiles.nome` | Não usar. Nome: `lawyers.name` → `user_metadata.full_name` → e-mail |
| `lawyers.nome` | `lawyers.name` |
| `lawyers.user_id` | `lawyers.id = auth.users.id` → `.eq('id', user.id)` |
| `tasks.assignee_id` | `task_assignees` (`task_id`, `lawyer_id`) |
| Plano só em `lawyers.plan` | Preferir `assinaturas` (status `ativa`, por `office_id`); `lawyers.plan` é fallback |

CEO/Dono do escritório: só quem for `offices.owner_id` (não confiar só em cargo legado).

---

## `lawyers`

Colunas **reais confirmadas** em produção (usar SOMENTE estas em select/insert/update):

| Coluna | Notas |
|--------|--------|
| `id` | PK = `auth.users.id` |
| `email` | |
| `name` | Nome do advogado (nunca `nome`) |
| `cpf` | |
| `oab_number`, `oab_uf` | |
| `phone`, `whatsapp` | |
| `cidade`, `estado`, `cep`, `endereco` | Endereço simples |
| `logo_url`, `signature_url`, `selfie_url`, `banner_url` | Mídia |
| `honorarios_pct`, `fee_percent` | |
| `trf_padrao`, `vara_padrao` | Legado |
| `role`, `plan`, `status` | |
| `trial_start`, `trial_expires_at` | |
| `docs_trial_used`, `docs_limit`, `docs_used_total`, `docs_count` | Cotas legadas (`docs_used` **não existe** — usar `docs_used_total`) |
| `onboarding_done`, `tutorial_concluido`, `tutorial_chat_concluido` | tutorial_chat: 1º uso do chat IA |
| `last_seen`, `last_login`, `created_at`, `updated_at` | |
| `office_id`, `office_role`, `office_name` | Escritório |
| `specialty` | |
| `stripe_customer_id`, `stripe_subscription_id` | Stripe |
| `cor_peticao` | |
| `city` | Alias legado de cidade |
| `modulos_ativos` | jsonb |
| `dias_sem_contato_alerta` | |
| `is_super_admin` | |
| `papel_plataforma` | `admin_conteudo` etc. (Tarefa C / migration `20270103_C_personalizacao`) |
| `endereco_citacao_inss` | |
| `endereco_mesmo_escritorio` | boolean |
| `codigo_indicacao`, `indicado_por_id` | Z4 — link de indicação (migration `20270104_Z4_anual_indicacao`) |

**Não existem em produção (não selecionar/inserir):** `nome`, `user_id`, `docs_used`, `cargo`, `avatar_url`, `profiles`, `asaas_*`.

**Pendentes de migration** (código soft-fail até copiar `_COPIAR_NO_SUPABASE_LAWYERS_COLUNAS_PENDENTES.sql`):
`estilo_peticao`, `theme_preference`, `tutorial_passo`, `tutorial_minis`, `ia_aprender`, `ia_compartilhar_memoria_escritorio`, `atuo_sem_sociedade`, `endereco_cep` / `endereco_logradouro` / `endereco_numero` / `endereco_complemento` / `endereco_bairro` / `endereco_cidade` / `endereco_uf`.

**Tarefa D (autônomo)** — migration `20270108_D_sobre_escritorio`: `sobre_slogan`, `sobre_texto`, `sobre_areas`, `sobre_exibir` (espelho do card Sobre em `offices`).

### `ia_memoria`

Itens aprendidos (estilo/teses/preferências/rejeições). Preferências booleanas ficam em `lawyers` (colunas acima), upsert por `lawyers.id`. Ver migration `20270109_ia_memoria.sql`.

---

## `offices`

| Coluna | Notas |
|--------|--------|
| `id` | PK |
| `nome` | Nome do escritório (aqui é `nome`, não `name`) |
| `owner_id` | → `lawyers.id` (dono/CEO) |
| `parent_office_id` | Matriz (sub-escritórios) |
| `logo_url`, endereço, e-mails, `cnpj`, `oab_sociedade`, `team_name`, … | Ver migrations institucionais |
| `retencao_anexos_meses` | Prompt U — meses após encerramento do caso (padrão 12); migration `20261222_U_lgpd` |
| `retencao_cancelamento_inicio` / `exclusao_programada_em` / `retencao_aviso_d7_em` / `retencao_aviso_d1_em` | Prompt V / T-04 — janela de 30 dias pós-cancelamento/bloqueio |
| `descricao_curta` | Frase/resumo opcional (até ~60 chars) no topo da sidebar; se preenchida, substitui a linha automática (migration 20270116) |
| `sobre_slogan` / `sobre_texto` / `sobre_areas` / `sobre_exibir` | Card "Sobre o escritório" ao clicar na logo (Tarefa D, migration `20270108_D`); contatos reutilizam `telefone`, `email_comercial`, endereço |

### LGPD (Prompt U — `20261222_U_lgpd`)

| Tabela / coluna | Notas |
|--------|--------|
| `lawyers.termos_versao` / `termos_aceito_em` / `termos_aceito_ip` | Aceite no cadastro |
| `clients.caso_encerrado_em` | Base da retenção ao arquivar |
| `lgpd_exclusoes_log` | Auditoria de exclusões |
| `lgpd_acesso_documentos_log` | Quem abriu laudos/perícias/CNIS; `acao` visualizacao\|download (LGPD-2 / `20270109_LGPD2`) |
| `lgpd_retencao_avisos` | Aviso 7 dias antes do cron |

### Exportação e retenção pós-cancelamento (Prompt V — `20261223_V_exportacao`)

| Tabela / coluna | Notas |
|--------|--------|
| `exportacao_solicitacoes` | Pedidos de “Exportar tudo”; status `pendente`/`processando`/`pronto`/`erro`/`expirado`; zip no bucket `exportacoes`; link 7 dias |
| `retencao_cancelamento_log` | Auditoria: agendada, aviso_d7, aviso_d1, exclusao, cancelada_reativacao |
| Constante app | `DIAS_RETENCAO_POS_CANCELAMENTO = 30` (`lib/exportacao/constantes.ts`) |
| Cron | Mesmo `/api/cron/retencao-lgpd` (não criar cron novo) |
| Docs | `docs/backup.md` |

---

## `office_members`

| Coluna | Notas |
|--------|--------|
| `office_id`, `lawyer_id` | PK composta |
| `role` | Membership (ex.: dono, advogado, …) |
| `role_id` | → `office_roles` |
| `display_name` | Nome editável no membership |
| `created_at` | |

---

## `office_roles`

| Coluna | Notas |
|--------|--------|
| `id`, `nome`, `cor` | Cargo customizável |
| `is_system`, permissões | Ver migration de roles |

---

## `tasks`

| Coluna | Notas |
|--------|--------|
| `id`, `office_id` | `office_id` pode ser null (tarefa pessoal) |
| `titulo`, `descricao` | |
| `criado_por` | → `lawyers.id` |
| `responsavel_id` | Principal/legado → `lawyers.id` |
| `status` | `a_fazer` \| `em_andamento` \| `concluida` |
| `prioridade` | `baixa` \| `normal` \| `alta` \| `urgente` |
| `prazo`, `cliente_id`, `tipo_peticao`, `document_id`, `checklist` | |
| `tipo_tarefa` | peticao, protocolo, outro, … |
| `categoria` | `administrativo` \| `judicial` (migration 20270111) |
| `beneficio` | texto do benefício (migration 20270111) |
| `created_at`, `concluida_em`, `iniciada_em` | |
| `ocultar_criador`, `visibilidade` | `equipe` \| `responsavel` (UI não expõe; default equipe) |

**Não existe:** `assignee_id`.

### `office_checklist_templates`

| Coluna | Notas |
|--------|--------|
| `office_id`, `categoria`, `beneficio` | unique |
| `itens` | jsonb checklist |
| `created_by`, `updated_at` | |

Migration: `20270111_tasks_categoria_beneficio_checklist_templates.sql` (+ `_COPIAR_NO_SUPABASE_TASKS_CATEGORIA_BENEFICIO.sql`).

### `task_assignees` (responsáveis múltiplos)

| Coluna | Notas |
|--------|--------|
| `task_id`, `lawyer_id` | PK composta |
| `created_at` | |

Contar tarefas do usuário logado: filtrar `task_assignees.lawyer_id`, depois `tasks` com `status <> 'concluida'`.

### `task_watchers`

| Coluna | Notas |
|--------|--------|
| `task_id`, `lawyer_id` | PK composta |

---

## `cota_uso`

| Coluna | Notas |
|--------|--------|
| `user_id` | Nullable quando `escopo = 'office'` |
| `office_id` | |
| `periodo` | `'YYYY-MM'` (UTC) |
| `escopo` | `user` \| `office` |
| `peticoes`, `mensagens`, `anexos`, `contratos_ia` | Contadores |
| `updated_at`, `created_at` | |

Uniques parciais: `(office_id, periodo)` se office; `(user_id, periodo)` se user.

---

## Armazenamento (F1-03)

Migration: `20261214_B_armazenamento.sql` (+ `_COPIAR_NO_SUPABASE_20261214_B_armazenamento.sql`).
Limites em `lib/planos/limites.ts` (`espacoBytes`, `memoriaItens`, PDF/imagem/páginas).

### `armazenamento_arquivos`

| Coluna | Notas |
|--------|--------|
| `lawyer_id`, `office_id`, `client_id` | Escopo = cota (office compartilhado no Médio/Enterprise) |
| `bucket`, `path`, `nome`, `mime`, `size_bytes` | Storage privado; URLs sempre assinadas |
| `tipo` | `pdf` \| `imagem` \| `documento_gerado` \| `outro` |
| `contexto` | `ia` \| `chat` \| `peticao` \| `cliente` \| `modelo` \| `prova` \| `outro` |
| `deleted_at`, `deleted_by` | Lixeira 30 dias — espaço libera na hora |

### `armazenamento_uso` / `armazenamento_cota_mensal`

Cache de bytes + contadores mensais (`pdf_count`, `imagem_count`, `paginas_leitura`), escopo `user` \| `office`.

RPCs: `armazenamento_somar_bytes`, `armazenamento_lixeira_expirada` (cron).

---

## `assinaturas` (plano efetivo)

| Coluna | Notas |
|--------|--------|
| `lawyer_id`, `office_id` | |
| `plano`, `ciclo` | mensal/anual |
| `status` | `pendente` \| **`ativa`** \| `cancelada` \| `past_due` \| `expirada` |
| provedor / Asaas ids, `valor_centavos`, `current_period_end`, `metadata` | |

Plano do escritório: assinatura **ativa** por `office_id` (raiz) / dono → fallback `lawyers.plan` do dono.

Enterprise → UI: **"Uso ilimitado"**.

Preço anual: `mensal × 12 × (1 − DESCONTO_ANUAL_PCT/100)` em `lib/pagamentos/constantes.ts` (`DESCONTO_ANUAL_PCT` começa em `0` até Kauã definir). Cotas continuam mensais no ciclo anual.

### Indicação (PROMPT Z4 — `20270104_Z4_anual_indicacao`)

| Tabela / coluna | Notas |
|--------|--------|
| `lawyers.codigo_indicacao` | Código do link `marple.com.br/r/CODIGO` (unique parcial) |
| `lawyers.indicado_por_id` | → `lawyers.id` (denormalizado) |
| `indicacoes` | Relação indicador→indicado; status `pendente` / `aguardando_arrependimento` / `liberada` / `bloqueada` / `cancelada` |
| Recompensa | Só após 1º pagamento confirmado + `INDICACAO_DIAS_ARREPENDIMENTO` (7); cron `indicacao-recompensas` |
| Antifraude | Mesmo CPF/OAB/CNPJ/cartão/IP/dispositivo; autoindicação; limite mensal |

Migration: `20270104_Z4_anual_indicacao.sql` (+ `_COPIAR_NO_SUPABASE_20270104_Z4_anual_indicacao.sql`).

---

## Chat

### `chat_conversations`

| Coluna | Notas |
|--------|--------|
| `id`, `office_id` | |
| `type` | `private` \| `group` \| `general` |
| `name`, `description`, `photo_url`, `fundo_url` | |
| `fechado` | boolean (grupo) |
| `created_by`, timestamps, `last_message_*` | |

### `chat_conversation_members`

| Coluna | Notas |
|--------|--------|
| `conversation_id`, `user_id` | PK; `user_id` → `lawyers.id` |
| `role` | `admin` \| `member` |
| `joined_at` | |

### Outras

- `chat_messages` (`conversation_id`, `sender_id`, `content`, …)
- `chat_reads` (`conversation_id`, `user_id`, `last_read_at`)

---

## `base_juridica_itens` (F3-03)

| Coluna | Notas |
|--------|--------|
| `id` | PK |
| `tipo` | `lei` \| `artigo` \| `sumula` \| `tema` \| `instrucao_normativa` \| `portaria` \| `valor` |
| `identificador` | Forma legível (ex.: Lei 8.213/1991, art. 25, II) |
| `identificador_norm` | Unique — chave de comparação |
| `ementa`, `fonte_url` | Texto curto + URL oficial |
| `vigencia_inicio`, `vigencia_fim` | date |
| `status` | `rascunho` \| `pendente` \| `vigente` \| `revogado` (`pendente` = monitor aguardando admin_conteudo) |
| `revisado_em`, `revisado_por` | → `lawyers.id` |
| `observacoes`, `created_at`, `updated_at` | |

### `base_juridica_citacao_decisoes` (F3-04)

| Coluna | Notas |
|--------|--------|
| `document_id` | → `documents.id` (nullable) |
| `citacao`, `citacao_norm` | Trecho / chave |
| `decisao` | `manter` \| `remover` \| `substituir` |
| `substituicao_identificador`, `substituicao_item_id` | Se substituir |
| `user_id`, `created_at` | → `lawyers.id` |

Migration: `20261218_K_base_juridica.sql` (+ `_COPIAR_NO_SUPABASE_20261218_K_base_juridica.sql`).  
RLS: SELECT autenticado nos itens; escrita só `is_super_admin`. Decisões: insert pelo próprio user.  
Docs: `docs/base-juridica.md`.

---

## `ia_faq` (F4-07 / PROMPT S)

FAQ do chat com respostas revisadas. Matching **textual** (pg_trgm) — sem pgvector no projeto.

| Coluna | Notas |
|--------|--------|
| `id` | PK |
| `pergunta_canonica` | Forma oficial |
| `variacoes` | text[] — enunciados alternativos |
| `resposta_revisada` | Texto humano |
| `fonte_item_id` | → `base_juridica_itens.id` (opcional) |
| `texto_busca` | Concatenação para ranking (trigger) |
| `status` | `rascunho` \| `vigente` \| `vencida` \| `revogada` |
| `validade_ate` | date — se passada, não usa |
| `revisado_em`, `revisado_por` | → `lawyers.id` |
| `usos_count` | Quantas vezes a FAQ foi usada no chat |
| `observacoes`, `created_at`, `updated_at` | |

RPCs: `ia_faq_buscar_similares`, `ia_faq_registrar_uso`.  
Migration: `20261221_S_faq.sql` (+ `_COPIAR_NO_SUPABASE_20261221_S_faq.sql`).  
Docs: `lib/ia/faq/README.md`. Admin: `/admin` → **FAQ do chat**.

---

## `oab_tabelas` (cache seccional)

| Coluna | Notas |
|--------|--------|
| `id` | PK |
| `uf` | Unique — uma tabela vigente por seccional |
| `ano`, `nome` | Ano/nome da tabela oficial |
| `itens` | jsonb — itens previdenciários (judicial/administrativo) |
| `fonte_url`, `consultado_em` | Fonte e data da consulta (revalidar ~30 dias) |
| `verificado_por` | → `lawyers.id` (Super Admin que corrigiu) |
| `atualizado_em`, `meta` | |

Migration: `20270313_oab_tabelas_contrato_honorarios.sql` (+ `_COPIAR_NO_SUPABASE_OAB_TABELAS_CONTRATO.sql`).
RLS: SELECT autenticado; escrita só `is_super_admin`.

### `contract_fees` (ampliado na mesma migration)

- `meta` jsonb — bases percentuais, forma de pagamento, recurso, oab_uf, etc.
- `tipo` aceita também `mesclado`
- `etapa` aceita além do legado: `fixo`, `parcela`, `percentual_retroativo`, `percentual_proveito`, `percentual_danos`, `minimo`, `recurso`

---

## Modelos prontos (base Custódio / genéricos)

Tabela existente: `conteudo_modelos_prontos` (+ `conteudo_acessos` / visibilidade público/liberado/específico).

Migration `20261231_MODELOS_base` (+ `_COPIAR_NO_SUPABASE_20261231_MODELOS_base.sql`) adiciona:

| Coluna / recurso | Notas |
|--------|--------|
| `slug`, `familia`, `chave_modelo` | `custodio` \| `generico` \| `proprio`; chaves contrato/procurações |
| `arquivo_imprimir_*` / `arquivo_template_*` | originais/ vs custodio\|generico/ |
| `office_id`, `modo_preenchimento` | `campos` \| `so_imprimir` |
| Bucket privado `modelos-base` | Download só via signed URL / API |
| `offices.dados_documentos` | jsonb — Institucional → Dados para documentos |
| `clients.*` qualificação | `nacionalidade`, `rg_*`, `sabe_assinar`, `rogado_*`, `representante_*`, `curatela`, `complemento` (+ `data_nascimento` / `estado_civil` se ainda faltarem) |

Seed local: `npx tsx scripts/modelos/seed-modelos.ts` (service_role).

Categoria `declaracao` usada em Docs Rápidos (Institucional).

---

## Institucional (Tarefa B)

Migration: `20270102_B_institucional.sql` (+ `_COPIAR_NO_SUPABASE_20270102_B_institucional.sql`).

### `conteudo_institucional`

| Coluna | Notas |
|--------|--------|
| `tipo` | `orientacao` \| `cartilha` \| `secao_item` |
| `secao_id` | → `secoes_institucionais` (só secao_item) |
| `titulo`, `corpo` | Corpo texto rico; seed Marple = "Conteúdo em preparação" |
| `arquivo_path` | Path no bucket `institucional` |
| `origem` | `marple` \| `escritorio` \| `pessoal` |
| `office_id`, `owner_id` | Escopo |
| `visibilidade` | `publico` \| `escritorio` \| `privado` |
| `ativo`, `ordem` | |

RLS: marple leitura autenticada / escrita `is_admin_conteudo()` (hoje = `is_super_admin`, TODO-INTEGRACAO); escritorio membros; pessoal só dono.

### `secoes_institucionais`

| Coluna | Notas |
|--------|--------|
| `office_id`, `nome`, `icone`, `ordem` | Até 10 seções por escritório (app) |

### `cartilha_links_publicos`

| Coluna | Notas |
|--------|--------|
| `token`, `conteudo_id`, `expira_em` | Link público 30 dias, sem PII |
| `created_by` | → `lawyers.id` |

Rota pública: `/cartilha/[token]`.

### `uso_eventos`

| Coluna | Notas |
|--------|--------|
| `office_id`, `user_id` | Sem PII de cliente |
| `recurso` | `doc_rapido` \| `orientacao` \| `cartilha` \| `secao` |
| `acao` | `ver` \| `baixar` \| `preencher` \| `compartilhar` \| `criar` |
| `item_id` | uuid opcional |

Bucket privado: `institucional` (signed URL).

Função: `is_admin_conteudo()` — super admin OU `papel_plataforma`/`role` = `admin_conteudo` (migration `20270103_C_personalizacao`).

---

## Personalização / Relatórios / Revisão (Tarefa C)

Migration: `20270103_C_personalizacao.sql` (+ `_COPIAR_NO_SUPABASE_20270103_C_personalizacao.sql`).

### `personalizacao`

| Coluna | Notas |
|--------|--------|
| `escopo` | `office` \| `user` |
| `office_id`, `user_id` | Office: user_id null; user: user_id = lawyers.id |
| `chave` | Função (`peticao`, …) ou `doc:tipo:id` |
| `ativo` | boolean — ausente = ligado |

### `conteudo_versoes`

Histórico de uploads (PDF/DOCX/DOTX). Nova versão **não** apaga a anterior. Status: `rascunho` → `em_revisao` → `publicado` / `arquivado`.

### `revisao_conteudo` / `revisao_conteudo_ignorados`

Relatório pré-publicação (código + IA `revisao_conteudo` em `ia_usage`, sem cota do escritório).

UI: `/configuracoes/personalizacao`, `/admin/relatorios` (só super admin).

---

## Modelos pessoais

### `modelos_pessoais`

| Coluna | Notas |
|--------|--------|
| `lawyer_id`, `autor_id`, `office_id` | Autor = advogado; privado por padrão |
| `nome` / `titulo`, `variaveis` (jsonb) | Campos com `variavel` true/false |
| `arquivo_*`, `preview_*`, `aviso_pdf` | Template DOCX clonado |
| `origem_arquivo` | `docx` \| `pdf` \| `pdf_escaneado` \| `outro` |
| `revisao_visual_confirmada`, `pdf_escaneado`, `usos_count` | Flag “revise o visual” + contador |
| `visibilidade` | `privado` \| `escritorio` |
| `status` | `rascunho` \| `aprovado` \| `arquivado` |
| `regras_secoes` | jsonb — o que a IA deve/não deve escrever por seção (migration `20261221_R`) |
| `beneficio` | texto do benefício / tipo de peça |
| `origem_criacao` | `clone_chat` \| `criar_chat` \| `manual` \| `upload` \| `duplicar` |

### `modelos_pessoais_usos`

| Coluna | Notas |
|--------|--------|
| `modelo_id`, `lawyer_id`, `client_id`, `document_id`, `task_id` | Histórico de gerações |
| `formato` | `docx` \| `pdf` \| `zip` |

Migrations: `20261222_modelos_pessoais_clonagem.sql`, `20270108_modelos_pessoais_usos_revisao.sql`, `20261221_R_modelos_escritorio.sql` (+ `_COPIAR_NO_SUPABASE_*`).

---

## IA — contexto e custo (F1-01 / F1-02 / T-03)

Migrations: `20261214_A1_ia_contexto.sql`, `20261214_A2_ia_custo.sql`
(+ `_COPIAR_NO_SUPABASE_20261214_A1_ia_contexto.sql`, `_COPIAR_NO_SUPABASE_20261214_A2_ia_custo.sql`).

### `ia_conversations` (colunas novas)

| Coluna | Notas |
|--------|--------|
| `contexto_resumo` | Resumo compactado (~2–4k tokens) para a API; `messages` permanece completo |
| `fatos_fixos` | jsonb — cliente, NB, decisões, datas (nunca resumidos) |
| `tokens_estimados` | Última contagem/estimativa do contexto |
| `compactado_em` | timestamptz da última compactação |

### `ia_anexos_resumo`

Resumo estruturado gerado 1× no upload/análise (Haiku). Chat/petição usam o resumo, não o PDF inteiro.

| Coluna | Notas |
|--------|--------|
| `user_id`, `office_id`, `client_id` | Escopo |
| `storage_path`, `nome_arquivo`, `mime` | Referência ao arquivo |
| `resumo_estruturado` | jsonb (tipo, CNIS, datas, CID, indeferimento, valores, NB…) |
| `resumo_texto` | texto curto para prompt |
| `conversation_id` | opcional |

### `ia_usage`

| Coluna | Notas |
|--------|--------|
| tokens + `custo_brl` | já existentes |
| `custo_usd` | estimado (preços em `lib/ia/modelos.ts`; câmbio `USD_PARA_BRL = 5,4`) |

### `chat_acoes_log` / `chat_acoes_pendentes` (F2-01)

Log de ações do chat IA Geral + pendências de confirmação/desfazer.

| Tabela | Notas |
|--------|--------|
| `chat_acoes_log` | `user_id`, `office_id`, `acao`, `entrada_resumo` (sanitizado), `resultado`, `reversivel`, `undo_token` (10 min) |
| `chat_acoes_pendentes` | `token` único, `input` jsonb, `expires_at` 10 min, `used_at` / `cancelled_at` |

Migration: `20261217_G_chat_acoes.sql` (+ `_COPIAR_NO_SUPABASE_20261217_G_chat_acoes.sql`). Ver `docs/chat-acoes.md`.

---

## Qualidade — A/B às cegas e regressão (F3-08 / F3-09)

Migration: `20261220_O_ab_regressao.sql` (+ `_COPIAR_NO_SUPABASE_20261220_O_ab_regressao.sql`).

### `peticao_ab_avaliacoes` (colunas novas)

| Coluna | Notas |
|--------|--------|
| `sessao_id`, `caso_codigo`, `caso_rotulo` | Lote A/B |
| `tempo_a_ms`, `tempo_b_ms` | Latência por versão |
| `notas_a`, `notas_b` | jsonb 0–10: fundamentacao, fatos, pedidos, portugues, citacoes |
| `form_data` | Entrada usada na geração |
| `versao_a` / `versao_b` | `sonnet` \| `hibrido` (legado: `atual` \| `hibrida`) |

### `peticao_ab_sessoes`

Lote de ~10 casos; `criterio_aceite_ok` = Híbrido ≥ Sonnet em todos os critérios.

### `peticao_regressao_casos` / `peticao_regressao_runs`

Casos-padrão (~30) com `entrada` + `esperado` (teses, base_legal, pedidos, numeros). Exemplos 001–003 marcados para validar pelo Fernando. Runs com `taxa_acerto` e `passou`.

### `peticao_qa_gate`

Gate único por flag (ex.: híbrida SM rural). Só `pode_ativar` se A/B aceite **e** regressão OK — senão a API Admin recusa ligar a flag (“não ativar”).

---

## Checklist rápido para agentes

1. Advogado logado: `.from('lawyers').eq('id', user.id)` — nunca `user_id`.
2. Nome: `lawyers.name` (nunca `profiles` / `lawyers.nome`).
3. Tarefas do usuário: `task_assignees`, não `assignee_id`.
4. Plano: `assinaturas` status `ativa` por `office_id`; fallback `lawyers.plan`.
5. Escritório: `offices.nome` e `lawyers.office_id` / `office_role`.
6. Cota: colunas listadas em `cota_uso` acima (inclui `escopo`).
7. Não criar tabela nova só para “resolver” mismatch de nome de coluna.

## `documents` — revisão pós-geração (Prompt M)

| Coluna | Notas |
|--------|--------|
| `revisao_status` | `pendente` \| `em_revisao` \| `revisado` \| `erro` — download só com `revisado` |
| `revisao_pontos` | jsonb — pontos de atenção da revisão IA (migration `20261221_M`) |

Fallback soft: pontos também em `form_data._revisao_ia` se a coluna ainda não existir.  
Trigger Fase 3: ao gerar (`status = generated` + `pendente`) → `em_revisao` (não libera mais automaticamente).

---

## Monitor de fontes oficiais

Migration: `20270107_MONITOR_fontes.sql` (+ `_COPIAR_NO_SUPABASE_20270107_MONITOR_fontes.sql`).

### Autorização / auditoria

| Regra | Detalhe |
|--------|---------|
| Aprovar normas/jurisprudência/correções | Somente `papel_plataforma`/`role` = `admin_conteudo` |
| Super admin | Cópia dos avisos + painel `/admin/monitor` em **leitura** |
| Fallback | Se **não** houver admin_conteudo ativo, super admin pode aprovar |
| Auditoria | `monitor_itens.aprovado_por`, `aprovado_em`, `comentario` (e espelho em rejeição) |

Funções SQL: `is_admin_conteudo()` (super **ou** admin_conteudo), `existe_admin_conteudo_ativo()`, `pode_aprovar_monitor()`.

### `fontes_monitoradas`

| Coluna | Notas |
|--------|--------|
| `tipo` | `api` \| `pagina` \| `rss` |
| `categoria` | `valor` \| `norma` \| `jurisprudencia` |
| `frequencia` | `diaria` \| `semanal` |
| `ultimo_hash`, `ultima_checagem`, `ultimo_erro`, `erros_seguidos` | Saúde da fonte |

### `valores_oficiais`

| Coluna | Notas |
|--------|--------|
| `chave` | `salario_minimo`, `teto_rgps`, `limite_rpv`, `inpc_mes`, `ipca_mes`, … |
| `status` | `vigente` \| `agendado` \| `desfeito` \| `pendente_aprovacao` |
| `aplicado_por` | `ia` ou uuid do lawyer |
| `versao_anterior` | jsonb para Desfazer |

### `monitor_itens`

Fila do painel: pendentes / aplicados_ia / aprovado / rejeitado; link+trecho obrigatórios.

### `monitor_gasto_diario`

Acumulado diário de custo IA (`acao` em `ia_usage` = `monitor_fontes`).

`base_juridica_itens.status` passa a aceitar também `pendente`.

Cron: tarefa `monitor-fontes` dentro de `/api/cron/diario` (único cron Hobby).

---

## `cron_execucoes` (Hobby — cron diário consolidado)

Migration: `20270105_CRONS.sql` (+ `_COPIAR_NO_SUPABASE_20270105_CRONS.sql`).

| Coluna | Notas |
|--------|--------|
| `tarefa` | `armazenamento-lixeira`, `retencao-lgpd`, `lembretes-ativacao`, `cobranca-pix`, `intimacoes`, `alerta-custo-ia`, `monitor-fontes`, `varredura-modelos` |
| `status` | `ok` \| `erro` \| `pulado` |
| `inicio` / `fim` / `duracao_ms` | Medição por tarefa |
| `resultado` | jsonb resumo |
| `erro` | mensagem se `status=erro` |
| `origem` | `cron` \| `admin` \| `manual` |
| `acionado_por` | → `lawyers.id` (quando origem admin) |

RLS: SELECT só `is_super_admin()`; escrita via `service_role`.

Agendamento: `vercel.json` → `/api/cron/diario` às `0 9 * * *` (06:00 BRT). Rotas antigas `/api/cron/*` permanecem para disparo manual.

---

## Migrations de referência

- Tasks: `20261213_tasks.sql`, `20261217_tasks_tipo_assignees_watchers.sql`, `20261223_tasks_horarios_anonimato_eventos.sql`
- Monitor fontes: `20270107_MONITOR_fontes.sql`
- Crons: `20270105_CRONS.sql`
- Revisão petição (M): `20261221_M_revisao_pos_geracao.sql`
- Cota: `20261228_cota_limites_planos.sql`, `20261229_cota_escopo_office_atomico.sql`
- Assinaturas: `20261231_checkout_asaas_assinaturas.sql`
- Anual + indicação (Z4): `20270104_Z4_anual_indicacao.sql`
- Chat: `20261210_chat_v2.sql`, `20270102_chat_grupos_whatsapp.sql`, `20270106_chat_rls_grupo_admin_fundo.sql`
- Offices: `20261210_offices_institucional.sql`, `20261212_office_roles_permissoes_convites.sql`
- Modelos pessoais: `20261222_modelos_pessoais_clonagem.sql`, `20270108_modelos_pessoais_usos_revisao.sql`
