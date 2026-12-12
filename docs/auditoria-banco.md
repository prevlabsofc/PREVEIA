# Auditoria de uso do banco Supabase (RAM / compute Nano)

Data: 2026-05-12 (atualizado 2026-12-12 — Realtime Broadcast / auth proxy)  
Repositório: `C:\Users\User\preveia`  
Objetivo: reduzir pressão de memória/conexões no Postgres Nano sem alterar parâmetros do Postgres e **sem aplicar migrations remotamente**.

---

## Diagnóstico pg_stat_statements (antes)

| Sintoma | Causa provável |
|---------|----------------|
| ~107k leituras WAL Realtime | `postgres_changes` em chat_messages, chat_reads, chat_conversations, office_members |
| Canais recriados em loop | Vários `useEffect` criando `.channel()` sem ref-count |
| `chat_unread_total` ~1452× | Polling / re-fetch a cada evento Realtime |
| `chat_active_views` upsert ~1213× | Heartbeat 15s em `lib/chat-presence.ts` |
| `auth.getUser` ~30k× | `proxy.ts` / `updateSession` em toda requisição |

## Mudanças desta rodada (depois — código; SQL manual)

| Área | Antes | Depois |
|------|--------|--------|
| Chat (msgs, leituras, convs) | `postgres_changes` | **Broadcast** no canal `chat_bc_office_{officeId}`; emit após insert/leitura |
| Quem vê a conversa | Heartbeat 15s em `chat_active_views` | **Presence** + upsert/delete só ao entrar/sair |
| Badge chat | RPC a cada evento | Contador **local** + RPC 1× ao load + re-sync ao foco (máx. 1×/60s) |
| Equipe no chat | `postgres_changes` office_members | Refresh ao foco (60s) + broadcast `equipe_refresh` opcional |
| Notificações | postgres_changes (ok) | **1 canal** por usuário com filtro `lawyer_id`, via `useChannel` |
| Canais | Duplicados | `lib/realtime/channel-manager.ts` + `useChannel` (ref-count, pause aba oculta) |
| Proxy / sessão | `getUser()` sempre | `getClaims()` se JWT válido; `getUser()` só perto do expirar |
| Matcher proxy | Parcial | Exclui `_next/*`, assets, `api/health`, extensões estáticas |
| Tarefas mobile badge | 2 queries `task_assignees` + `tasks` | `GET /api/tarefas/badge` (1 request) |
| Publicação Realtime | 8+ tabelas chat/equipe | **Só `notifications`** (migration `20270315_*` — colar manualmente) |

### `postgres_changes` — inventário no código

| Arquivo | Destino |
|---------|---------|
| `ChatInternoApp.tsx` (messages, conversations, reads, office_members) | **Broadcast** / refresh foco |
| `lib/chat-unread-realtime.ts` | **Broadcast** (canal escritório compartilhado) |
| `NotificationBell.tsx` | **Mantido** com filtro `lawyer_id=eq.{userId}` |

### Tabelas `supabase_realtime` (após colar SQL)

**Ficam:** `public.notifications`  
**Saem:** `chat_messages`, `chat_reads`, `chat_conversations`, `chat_conversation_members`, `office_members`, `chat_user_prefs`, `chat_escritorio`

### Meta de medição

Com **1 usuário navegando 5 minutos** após deploy + SQL:

- Menos de **300** requisições HTTP à API do app (monitorar Network / logs Vercel).
- **Nenhuma** leitura contínua de WAL para tabelas de chat (Dashboard → Realtime / métricas WAL).
- Canais ativos por aba: **≤ 3** (log `[realtime] canais ativos` em dev).

---

## 1) Conexões diretas

### Achados
| Padrão | Situação |
|--------|----------|
| `pg` / `new Pool` / `postgres(` | **Não usado na app.** Só em `scripts/aplicar-migration-access-token.mjs` (script opcional de migração). |
| `DATABASE_URL` / `POSTGRES_URL` | Só no script acima. |
| Drizzle / Prisma / Kysely | **Ausentes.** |

Runtime Next.js fala com Supabase via **HTTP (PostgREST / Auth / Realtime)** — não há pool TCP persistente nas rotas serverless.

### Correções
Nenhuma troca para pooler 6543 necessária (não havia conexão direta em API).

---

## 2) Clientes Supabase

### Achados
- Singleton canônico: `lib/supabase/client.ts` (`createClientComponentClient`).
- **Problema:** dezenas de arquivos criavam `createBrowserClient` próprio; vários **recriavam a cada render** (`layout` do dashboard, `NotificationBell`, `ChatUnreadBadge`, login/registro).
- Servidor: `createServerClient` por request — OK.
- Admin: `getAdminClient` / `supabaseAdmin` singleton OK; `tryCreateAdminClient()` recriava cliente a cada chamada.

### Correções
| Arquivo | Mudança |
|---------|---------|
| `lib/supabase/client.ts` | Singleton unificado com `@supabase/ssr` + alias `getBrowserSupabase()`. |
| `app/(dashboard)/layout.tsx` | Usa singleton. |
| `components/notifications/NotificationBell.tsx` | Usa singleton. |
| `components/chat/ChatUnreadBadge.tsx` | Usa singleton. |
| `components/chat/ChatInternoApp.tsx` | Usa singleton. |
| `components/layout/MobileBottomNav.tsx` | Usa singleton (removeu `badgesSupabase` módulo). |
| `app/(auth)/login/page.tsx` | Usa singleton. |
| `app/(auth)/registro/page.tsx` | Usa singleton. |
| `lib/supabase/admin.ts` | `tryCreateAdminClient()` → `getAdminClient()` (singleton). |

### Pendência
Ainda há páginas/componentes com `createBrowserClient` no topo do módulo (singleton local por chunk). Não migrados em massa para não inflar o diff; prioridade foi layout + realtime + auth. Próximo passo: migrar providers (`OfficeProvider`, etc.) para `createClientComponentClient`.

---

## 3) Realtime

### Achados
| Local | Cleanup `removeChannel` | Filtro | Visibility |
|-------|-------------------------|--------|------------|
| `ChatInternoApp` (mensagens/conversas/reads) | Sim | Conversas: sem filtro; messages sem `office_id` | Não |
| `ChatInternoApp` (office_members) | Sim | Só JS | Não |
| `ChatUnreadBadge` | Sim | Sem filtro | Não |
| `MobileBottomNav` badges | Sim (com race) | Sem filtro | Não |
| `NotificationBell` | Sim | `lawyer_id=eq.` | Não |

**Duplicação:** até 3 canais ouvindo `chat_messages`/`chat_reads` na mesma aba (sidebar + mobile + chat aberto).

### Correções
| Arquivo | Mudança |
|---------|---------|
| `lib/supabase/realtime-visibility.ts` | Helper: desinscreve na aba oculta, reinscreve ao voltar. |
| `lib/chat-unread-realtime.ts` | **1 canal compartilhado** de badge de chat por aba; `chat_reads` filtrado por `user_id`. |
| `ChatUnreadBadge` + `useMobileNavBadges` | Passam a compartilhar o canal; sem canal duplicado. |
| `NotificationBell` | Visibility + filtro `lawyer_id` mantido. |
| `ChatInternoApp` | Visibility; `chat_conversations` filtrado por `office_id`; `office_members` filtrado quando escopo único; `chat_reads` sem filtro de user (precisa leituras dos pares — RLS limita a participantes). |

### Limitação documentada
`chat_messages` **não tem** `office_id`. O Realtime só filtra `column=eq.value`. Badges/lista do escritório não podem filtrar por múltiplas conversas no servidor; mitigação: RLS + canal único + pause em aba oculta.

---

## 4) Loops e polling

### Achados
- `ConsumoSidebar`: **polling 60s** + cache TTL 60s; `officeId` no header mas **não** na chave de cache → risco de dado cruzado entre escritórios.
- `MobileBottomNav`: polling 60s de badges.
- `chat-presence`: heartbeat 15s (aceitável com conversa aberta).
- Sem TanStack Query / SWR / `refetchInterval`.
- Retries de consumo: máx. 2, sem backoff.

### Correções
| Arquivo | Mudança |
|---------|---------|
| `ConsumoSidebar.tsx` | Removido `setInterval`. Load 1x ao montar / troca de escritório + eventos `marple:consumo-refresh` / `marple:limite-cota`. Passa `officeId` na chave de cache. |
| `MobileBottomNav` (`useMobileNavBadges`) | Removido polling 60s; refresh de tarefas ao voltar à aba; chat via Realtime compartilhado. |
| `consumo-fetch.ts` | Backoff curto entre tentativas falhas (máx. 2). |

### Como atualizar consumo após petição/mensagem
Disparar `refreshConsumo()` / evento `marple:consumo-refresh` (já usado na página de IA). Garantir o mesmo em fluxos de agentes/petição que ainda só emitem `marple:limite-cota`.

---

## 5) Queries pesadas

### Achados (alto impacto)
- `documentos/page.tsx`: `select('*')` sem limit.
- `api/tarefas/route.ts`: `select('*')` sem limit.
- `lib/clients-scope.ts`: sem limit; fallback `'*'`.
- `ChatInternoApp`: conversas `*`, mensagens limit 300.
- Notificações API: ok com limit (default 20).
- Contagens: já usavam `count: 'exact', head: true` na maior parte.

### Correções
| Arquivo | Mudança |
|---------|---------|
| `documentos/page.tsx` | Colunas explícitas + `.limit(200)` (+ pessoais 100). |
| `api/tarefas/route.ts` | Colunas explícitas + `.limit(200)`. |
| `lib/clients-scope.ts` | Removido `'*'`; `.limit(500)`. |
| `api/clientes/route.ts` | Fallback legado com colunas + limit 500. |
| `ChatInternoApp` | Conversas: colunas + limit 100; mensagens: últimas **50** (order desc + reverse). |
| `lib/notifications.ts` | `NOTIF_PAGE_SIZE = 30`. |

### Pendências (baixo risco / escopo amplo)
- Páginas `ia`, `agentes`, `contratos`, `prazos`, `blog`, etc. ainda têm `select('*')` em listas secundárias.
- Dashboard: cards já com limites razoáveis; RPC única de agregação **não** criada (risco/benefício — documentado como melhoria futura).
- N+1: import CSV de clientes, `criarNotificacoes` por destinatário, URLs assinadas de anexos no chat — não refatorados nesta rodada.

---

## 6) Índices

### Já existentes (amostra)
`20270312_indexes_listas_frequentes.sql` e migrations de chat/tasks/notifications cobriam parte dos índices (documents/clients/office_members/chat_messages/cota_uso).

### Criados nesta auditoria (arquivos apenas — **não aplicados**)

| Arquivo |
|---------|
| `supabase/migrations/20270314_indexes_auditoria_ram.sql` |
| `supabase/migrations/_COPIAR_NO_SUPABASE_INDEXES_AUDITORIA_RAM.sql` |

Índices (`create index if not exists`):
- `lawyers_office_id_idx`, `lawyers_email_idx`
- `office_members_office_idx`, `office_members_lawyer_idx`
- `tasks_office_created_idx`
- `task_assignees_lawyer_id_idx`, `task_assignees_task_id_idx`
- `notifications_lawyer_read_created_idx`, `notifications_user_created_desc_idx`
- `chat_messages_conversation_created_desc_idx`
- `chat_conversation_members_user_id_idx`, `chat_conversation_members_conversation_id_idx`
- `documents_office_created_idx`, `documents_client_id_idx`
- `clients_office_id_idx`
- `cota_uso_user_periodo_idx`, `cota_uso_office_periodo_idx`
- `assinaturas_office_id_idx`, `assinaturas_lawyer_id_idx`

---

## 7) Políticas RLS

### Achados
- `mesmo_escritorio`, `is_membro_conversa`, `sou_membro_conversa` já eram **STABLE + SECURITY DEFINER** (migrations 20270114 / 20270107).
- Policies recentes usam `(select auth.uid())`.
- Stubs `is_dono_grupo` / `is_gestor_unidade` em 20270114 usavam `auth.uid()` nu no corpo da função.
- Policies legadas (ex. escopo multi-escritório 20261224) ainda podem ter `auth.uid()` direto — reescrita completa é ampla.

### Correções (arquivos apenas)
| Arquivo |
|---------|
| `supabase/migrations/20270314_rls_auth_uid_otimizacao.sql` |
| `supabase/migrations/_COPIAR_NO_SUPABASE_RLS_AUTH_UID_OTIMIZACAO.sql` |

Reafirma helpers com `search_path = public, pg_temp` e `(select auth.uid())` em `is_dono_grupo` / `is_gestor_unidade` / `sou_membro_conversa`.

### Pendência
Auditoria linha a linha de **todas** as policies antigas para trocar `auth.uid()` → `(select auth.uid())` — fazer incrementalmente.

---

## Pendências manuais (usuário)

1. Abrir **Supabase Dashboard → SQL Editor**.
2. Colar e executar, nesta ordem sugerida:
   1. `_COPIAR_NO_SUPABASE_INDEXES_AUDITORIA_RAM.sql`
   2. `_COPIAR_NO_SUPABASE_RLS_AUTH_UID_OTIMIZACAO.sql`
   3. `_COPIAR_NO_SUPABASE_REALTIME_PUBLICATION_BROADCAST.sql` (**obrigatório** para cortar WAL do chat)
3. **Não** rodar `supabase db push` / `migration up` neste fluxo.
4. Após deploy do código: monitorar Dashboard → Database → Memory / Connections e Realtime.

---

## Resultado do `npm run build`

**Passou** (exit 0, 2026-12-12). Next.js 16.2.9 — compile + TypeScript + geração de páginas OK.

---

## Resumo executivo

| Área | Impacto esperado na Nano |
|------|--------------------------|
| Menos clientes browser + Realtime duplicado | Menos websockets / estado Auth |
| Pause Realtime em aba oculta | Menos fan-out ocioso |
| Sem polling consumo/badges | Menos queries periódicas |
| Listas com limit + colunas | Menos I/O e work_mem por request |
| Índices (após colar SQL) | Seq scans → index scans nas listagens |
| RLS helpers | Menos reavaliações de `auth.uid()` |

---

## F0-02 — Tipagem Database e colunas inexistentes (2026-12-12)

### Colunas removidas (tipos / selects)

| Coluna / tabela | Ação |
|-----------------|------|
| `documents.qualidade_pendente` | Fora dos tipos; flag só em `form_data` |
| `documents.type` | Fora dos tipos (usar `agent_type`) |
| `documents.mime_type` / `documents.file_url` | Fora dos tipos (ficar em `form_data`) |
| `profiles` | Tabela inexistente — não tipada |
| `lawyers.nome` / `lawyers.user_id` / `lawyers.sexo` | Fora dos tipos (`name` / `id` / sexo em `clients`) |
| `lawyers.state` | Select trocado por `estado` no diretório público |
| `offices.descricao_curta` / `tipo_atuacao` / `onboarding_escritorio_*` | Fora do tipo `offices` e de `OFFICES_SELECT_SAFE` |
| `offices` incompleto | Tipo alinhado às colunas reais: `id, nome, cnpj, oab_sociedade, logo_url, cep, logradouro, numero, complemento, bairro, cidade, uf, email_intimacao, email_comercial, telefone, created_at, owner_id, team_name, parent_office_id, is_active` |
| `contract_fees` | Tipo expandido com `client_id`, `valor`, `descricao`, timestamps |

### Arquivos corrigidos (escopo F0-02)

| Arquivo | Mudança |
|---------|---------|
| `lib/supabase/database.types.ts` | Schema tipado (sem colunas fantasma); `offices` e `contract_fees` alinhados |
| `lib/supabase/client.ts` | `createBrowserClient<Database>` + retorno `SupabaseClient<Database>` |
| `lib/supabase/server.ts` | Já tipado `createServerClient<Database>` |
| `lib/supabase/admin.ts` | Já tipado `createClient<Database>` |
| `lib/offices-select.ts` | Select canônico seguro (já existia) |
| `lib/supabase/query-errors.ts` | Helper 42703 (já existia) |
| `scripts/gen-database-types.mjs` | Gerador alinhado (sem `documents.type`; offices/contract_fees corretos) |
| `lib/office-invites-accept.ts` | Removido select `offices.tipo_atuacao` |
| `app/api/gerar-documento/route.ts` | Removido `tipo_atuacao` do select de `offices` |
| `app/advogados/page.tsx` | `lawyers.state` → `estado` |
| `app/advogado/[slug]/page.tsx` | UI usa `estado` |
| `components/motion/AdvogadosGrid.tsx` | Prop `estado` |
| `components/clientes/ResumoDocumentosCliente.tsx` | Singleton tipado; qualidade só em `form_data` |
| `components/documentos/ExtracaoPdfDocumento.tsx` | Singleton tipado; URL só em `form_data` |
| `package.json` (`@supabase/ssr`) | **0.6.1 → 0.8.0** — corrige `Insert/Select = never` com supabase-js 2.108 |

### tsc do escopo F0-02

`lib/supabase/*`, `offices-select`, `query-errors`, `ResumoDocumentosCliente`, `ExtracaoPdfDocumento`, `checklist-inss` (uso de form_data): **sem erros**.

Erros restantes (~240) estão em dashboard/auth/chat/APIs de outros agentes — listados abaixo.

### Pendências para outros agentes

| Arquivo | Linha (aprox.) | Coluna / problema | Agente |
|---------|----------------|-------------------|--------|
| `app/(dashboard)/configuracoes/page.tsx` | ~113 (`CONFIG_LAWYER_SELECT`) | Select com colunas pendentes (`estilo_peticao`, `endereco_cep`…, `receber_lembretes`, `atuo_sem_sociedade`) → `GenericStringError` | 1 / 4 |
| `app/(dashboard)/configuracoes/page.tsx` | ~283 | Patch `offices.descricao_curta` (fora do select safe) | 1 / 4 |
| `app/(dashboard)/institucional/page.tsx` | 241–247, 268, 341, 499–508 | `lawyers.endereco_*` / `atuo_sem_sociedade`; `offices.tipo_atuacao` / `descricao_curta` / `onboarding_*` | 1 / 4 |
| `app/(dashboard)/escritorio/[id]/page.tsx` | 140, 375, 656 | `offices.descricao_curta` | 1 |
| `app/(dashboard)/contratos/page.tsx` | 185, 486 | `modelos_pessoais.tipo`, `preview_clone` | 4 |
| `app/(dashboard)/ia/page.tsx` | 2638 | `clients.data_nascimento` (usar `birth_date`) | 4 |
| `app/(dashboard)/layout.tsx` | 256+ | Comentário/`onboarding_escritorio_concluido` | 1 / 4 |
| `app/(dashboard)/clientes/[id]/page.tsx` | — | Já usa `form_data.qualidade_pendente` (ok); outros TS (ParamValue) | 4 |
| `components/layout/SidebarBrand.tsx` | — | Pode ler `descricao_curta` fora do select safe | 1 |
| `components/office/OfficeProvider.tsx` | — | Provider escritório (escopo Agente 1) | 1 |
| `components/cadastro/CadastroIncompletoProvider.tsx` | 353+ | Insert `tipo_atuacao` / `onboarding_escritorio_concluido` via RPC | 1 |
| `components/chat/ChatInternoApp.tsx` | 481, 633 | `chat_conversations.last_message_content`, `chat_messages.sender_name` | 3 |
| `lib/chat-presence.ts` / `lib/notifications.ts` | — | Escopo chat/notificações | 3 |
| `app/onboarding/page.tsx` | 179–250 | `tipo_atuacao` / `onboarding_escritorio_concluido` | 5 |
| `app/(auth)/registro/page.tsx` | 231–232 | Idem no create de escritório | 5 |
| `lib/auth/google-oauth.ts` | 186–187 | Idem | 1 / 5 |
| `lib/tipo-atuacao.ts` / `lib/criar-escritorio.ts` | — | Enviam `tipo_atuacao`/`onboarding_*` na RPC (soft-fail se coluna ausente) | 1 |
| `app/api/escritorio/filiais/route.ts` | 91–110 | Insert com `tipo_atuacao` / soft-fail | 1 |
| `app/api/escritorio/filiais/[id]/route.ts` | 121–123 | Patch `descricao_curta` | 1 |
| `app/api/lembretes-contato/route.ts` | 62–101 | `lawyers.dias_alerta_sem_contato` (existe `dias_sem_contato_alerta`); `clients.ultimo_contato` | — |
| `app/api/clientes/route.ts` | 38 | `clients.import_id` | — |
| `app/api/tarefas/checklist-modelo/route.ts` | 64–135 | Select `office_checklist_templates.id` (PK real é composta) | — |
| `app/api/modelos-pessoais/**` | várias | Colunas `arquivo_*` / `preview_*` / `aviso_pdf` / `versao` faltando no tipo strict (ou select indevido) | — |
| `components/equipe/EspacoIndividual.tsx` | 296, 306 | `modelos_pessoais.tipo` | — |
| `components/ia/PreencherModeloPessoalCard.tsx` | 146 | `clients.data_nascimento` → `birth_date` | — |
| `components/dashboard/PeticoesStatusDonut.tsx` | 108–123 | Já em `form_data` (ok); escopo dashboard | 4 / 5 |

**Não criar migrations / não inventar colunas.** Preferir colunas reais de `docs/schema-producao.md` ou soft-fail + fallback.

---

## Integração (PROMPT 6 — Fase 0)

Data: 2026-12-12  
Resultado: `npx tsc --noEmit` **OK** · `npm run build` **OK**

### Convites (`office_invites`)

- Tipagem estrita em `lib/supabase/database.types.ts` (chave real: **`code`**; sem coluna `id` no tipo de produção).
- Updates/aceite/revogação/expiração usam `.eq('code', …)` em:
  - `app/(auth)/registro/page.tsx`
  - `lib/office-invites-accept.ts`
  - `app/api/validar-convite/route.ts`
  - `app/api/convites/enviar/route.ts` / `pendentes`
  - `components/institucional/EquipeTab.tsx` (+ selects em equipe/escritório/institucional)
- Fluxo mantido: `status` / `accepted_at` / `accepted_by` / `revoked_at` / expirado.

### Tipagem / build (demais)

| Área | Correção |
|------|----------|
| Tabelas satélite | `Record` aberto compatível com supabase-js (evita `RejectExcessProperties` quebrado) |
| `modelos_pessoais` / chat | Colunas reais (`arquivo_*`, `preview_*`, `tipo`, `last_message_content`, `sender_name`, …) |
| `clients` select | `CLIENTS_SELECT_SAFE` só colunas tipadas; UI usa `birth_date` (não `data_nascimento`) |
| Updates dinâmicos | Helper `lib/supabase/as-db-patch.ts` (`asDbPatch` / `asRows`) — sem `as any` / `@ts-ignore` |
| Configurações | `select('*')` + cast `LawyerRow` (select string dinâmico → `GenericStringError`) |
| Lembretes | `dias_sem_contato_alerta`; select clients sem `ultimo_contato` tipado |
| Checklist escritório | PK composta → id sintético `categoria:beneficio` |
| Import desfazer | Delete por `client_ids` (sem filtrar `import_id` tipado) |

### Pendências que **não** exigem migration para o build

Colunas ainda soft-fail / RPC (podem falhar em runtime se a migration `_COPIAR_NO_SUPABASE_*` não foi colada):  
`estilo_peticao`, `endereco_*` detalhado, `atuo_sem_sociedade`, `receber_lembretes`, `offices.descricao_curta` / `tipo_atuacao` / `onboarding_*`, `clients.import_id` / `ultimo_contato`.

**Não foram criadas colunas nem rodadas migrations.**

---

## Ciclo restante (PROMPT 0-B — pós Fase 0)

Data: 2026-12-12  
Medição (1 aba, ~5 min, após deploy F0): `UPDATE lawyers SET tutorial_passo` **64×**, `SELECT lawyers.*` **64×**, `lawyer_oabs` **63×**, auth (`users`/`sessions`/`identities`/`mfa`) **64×** cada, `office_members` **126×** (~2× por ciclo).

### Causa raiz do ciclo ~5 s

1. **Motor:** `GuidedTour` tinha `onStepChange` nas deps do `useEffect`. A cada mudança de identidade do callback, o efeito re-disparava o passo atual.
2. **Escrita:** o `TourProvider` antigo fazia `persist({ tutorial_passo: index })` em todo passo → `UPDATE lawyers SET tutorial_passo`.
3. **Cascata:** o patch local do perfil (ou `emitProfileUpdated`) recriava o callback → novo disparo do efeito → novo UPDATE (~rede/RTT ≈ 5 s entre voltas).
4. **Pacote por volta:** cada refresh de perfil puxava auth + `lawyers` (+ OABs) e, em paralelo, **duas** leituras de `office_members` (`OfficeProvider` + `avaliarFazParteDeEquipe` / cadastro) → daí o **126×**.

### Correção (0-B) — escopo providers / tutorial / auth / perfil

- `tutorial_passo` **nunca** grava no banco (só `localStorage`); no banco só `tutorial_concluido` / `tutorial_minis` ao concluir/pular (1×).
- `GuidedTour` usa **ref** para `onStepChange`/`onFinish` (efeito só reage a `open` / `stepIndex` / `step.id`) — quebra o motor do loop mesmo se o callback mudar de identidade.
- `TourProvider`: `patchLawyer` via ref (não depende do objeto inteiro do context); perfil de equipe prefere `OfficeProvider.members` quando pronto (evita 2ª leitura `office_members` via `avaliarFazParteDeEquipe`).
- Providers canônicos em `components/providers/*`; paths antigos (`components/auth/AuthProvider`, `components/perfil/Lawyer*`) são **reexport fino**.
- `emitProfileUpdated` / `marple:profile-updated`: só após persistência real do tutorial (concluir/pular ou mini), nunca em efeito/render.
- `lib/supabase/as-db-patch.ts`: helper legítimo de tipagem para patches dinâmicos (não esconde coluna errada — quem chama deve filtrar chaves).

### ReferenceError (`Cannot access 't' before initialization`)

- Sintoma em produção (chunk minificado), visto em `/ia` e páginas do dashboard.
- `npx madge --circular` em `components/providers`, `components/tutorial`, `lib/perfil`, `lib/auth`: **sem ciclos** de import TS.
- Providers **não** importam uns aos outros pelo `components/providers/index.ts` (só arquivo direto: Auth ← Profile ← Office).
- Relação com o ciclo ~5 s: rejeição em promise no boot do chunk podia falhar o fetch de perfil → retry/remount → nova volta auth+perfil. O loop de `tutorial_passo` era independente (callback + UPDATE); corrigido no tutorial.
- TDZ fora deste escopo (ex.: `lib/chat` / outros barrels) fica para o agente dono daquela área.

### Meta de validação (dev)

Com `lib/dev/db-query-counter.ts` (1 usuário, 5 min): `tutorial_passo` **0** updates; `lawyers` / `lawyer_oabs` / `office_members` ≤ ~5 leituras cada; auth na casa de poucas dezenas; total &lt; 150.

### Build

`npm run build` **OK** (2026-12-12, pós 0-B).

---

## Bloqueio indevido «Teste encerrado» (plano efetivo) — 2026-12-12

### Causa raiz (texto-chave)

**`lawyers.plan` gravado e diferente de teste (ou assinatura ativa) era ignorado/rebaixado a trial**, e o bloqueio lia `trial_expires_at` como se o plano efetivo fosse teste — daí o aviso «Teste encerrado» e o corte da IA em contas pagas/Enterprise.

Detalhe das falhas combinadas:

1. **`lawyers.plan` desconhecido ou não-teste caía no passo “teste”** — alias não mapeado (ou plan pago sem linha em `assinaturas`) fazia o efetivo virar `trial`; com `trial_expires_at` no passado → bloqueio indevido.
2. **Assinatura ativa sem validação de `current_period_end` / busca unificada** escritório+dono+advogado; falha em achar `assinaturas.status = ativa` empurrava o fluxo para o trial do cadastro.
3. **Checagens duplicadas** usavam `trial_expires_at` do usuário logado sem a regra única — banner/cota/IA podiam divergir do plano real do escritório.
4. **Aviso longo na sidebar recolhida** espremia «Teste encerrado» na barra estreita (72px) em vez de ícone+tooltip + banner no conteúdo.

### Correção

Regra única (`lib/planos/plano-efetivo.ts` → `obterPlanoEfetivoDoUsuario` em `limites.ts`):

1. `is_super_admin` → Enterprise, sem trial  
2. Assinatura `ativa` (escritório/dono **ou** advogado) com `current_period_end` no futuro (ou nulo = legado)  
3. `lawyers.plan` **somente se não for teste** (valor gravado desconhecido ≠ trial)  
4. Só então trial (prazo do dono no escritório; do próprio se autônomo)

Consumo/cota (`resolverContextoCota`), `/api/consumo`, pacotes e armazenamento leem `obterPlanoEfetivoDoUsuario`.  
Banner: `<AvisoPlano/>` no topo da área de conteúdo do dashboard; sidebar recolhida → só ícone de alerta com tooltip.
