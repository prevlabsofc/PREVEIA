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
