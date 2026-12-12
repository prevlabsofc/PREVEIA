# Ações do chat IA Geral (F2-01)

Estrutura tipada para a IA **executar funções do app** via tool use (Anthropic), com as mesmas permissões e travas do servidor.

## Arquitetura: servidor vs navegador

| Camada | O que fica | Importar de |
|--------|------------|-------------|
| **Servidor** | Registro de ações, handlers, pipeline, log, pending, rate limit | `@/lib/chat-acoes` (tem `import 'server-only'`) |
| **Navegador** | Helpers de dados/injeção + metadados/rótulos de UI | `@/lib/chat-acoes/client` |
| **API** | Confirmar / cancelar / desfazer | `app/api/chat-acoes/*` — a tela chama via `fetch` |

**Regra de ouro:** Client Components (`'use client'`) **nunca** importam `@/lib/chat-acoes` (barrel), nem `acoes/*`, nem `app/api/**/route.ts`. Só `@/lib/chat-acoes/client` + rotas HTTP.

A execução das tools acontece no servidor (`/api/ia-consultora` + handlers). A UI só confirma/cancela/desfaz via:

- `POST /api/chat-acoes/confirmar`
- `POST /api/chat-acoes/cancelar`
- `POST /api/chat-acoes/desfazer`

### Lógica compartilhada (sem importar `route.ts`)

Handlers HTTP de petição vivem em `lib/peticao/*-server.ts` (`server-only`). Tanto a `route.ts` quanto as ações do chat chamam a mesma função:

| Função em `lib/` | Rota HTTP |
|------------------|-----------|
| `handleGerarDocumento` | `/api/gerar-documento` |
| `handleAvaliarPeticao` / `handleListarAvaliacoesPeticao` | `/api/peticao-avaliar` |
| `handlePeticaoAssistente` | `/api/peticao-assistente` |
| `handleAjustarTrechoPeticao` | `/api/peticao-ajustar-trecho` |

`lib/chat-acoes/peticoes/api.ts` usa esses handlers — **não** importa `app/api/.../route.ts`.

## Onde fica

| Caminho | Papel |
|---------|--------|
| `lib/chat-acoes/index.ts` | Junta os 4 grupos — **server-only**; **não editar** |
| `lib/chat-acoes/client.ts` | Tipos/metadados/helpers seguros para o navegador |
| `lib/chat-acoes/prompt-injection.ts` | Helpers puros (usados por server e client) |
| `lib/chat-acoes/acoes/clientes.ts` | Ações de clientes |
| `lib/chat-acoes/acoes/contratos.ts` | Ações de contratos |
| `lib/chat-acoes/acoes/peticoes.ts` | Ações de petições |
| `lib/chat-acoes/acoes/app.ts` | Tarefas, prazos, consultas, plano, tutorial… |
| `lib/chat-acoes/executar.ts` | Pipeline + travas |
| `lib/peticao/*-server.ts` | Lógica HTTP compartilhada de petição |
| `app/api/chat-acoes/*` | Confirmar / cancelar / desfazer |
| `supabase/migrations/20261217_G_chat_acoes.sql` | Tabelas `chat_acoes_log` e `chat_acoes_pendentes` |

Migration espelho para colar no Dashboard:

`supabase/migrations/_COPIAR_NO_SUPABASE_20261217_G_chat_acoes.sql`

## Como adicionar uma ação nova

1. Escolha o **arquivo de grupo** (não mexa no `index.ts`).
2. Defina a ação com `ChatAcaoDefinicao` (arquivo já tem `server-only`):

```ts
import { z } from 'zod'
import type { ChatAcaoDefinicao } from '@/lib/chat-acoes/tipos'

const schema = z.object({
  cliente_id: z.string().uuid(),
})

export const minhaAcao: ChatAcaoDefinicao<typeof schema> = {
  nome: 'cadastrar_exemplo',          // = nome da tool Anthropic
  descricao: 'O que a IA deve saber…', // description da tool
  schema,
  permissao: 'view_all_clients',       // ou null
  precisaConfirmacao: true,            // true se apaga/altera/consome cota
  consomeCota: false,                  // ou { tipo: 'peticao', quantidade: 1 }
  reversivel: false,
  resumoConfirmacao: (input) => `Vai fazer X com ${input.cliente_id}`,
  async handler(ctx, input) {
    // Use ctx.supabase (sessão do usuário / RLS). Nunca service_role para burlar.
    // Chame a mesma lógica em lib/ que o botão do app usa — nunca importe route.ts.
    return {
      ok: true,
      mensagem: 'Cliente cadastrado',
      href: `/clientes/${input.cliente_id}`,
      hrefLabel: 'Abrir cliente',
    }
  },
}

// no array do grupo:
export const ACOES_CLIENTES: ChatAcaoDefinicao[] = [minhaAcao]
```

3. Se a tela precisar de rótulo amigável, acrescente em `CHAT_ACOES_META_CLIENTE` em `lib/chat-acoes/client.ts`.
4. A tool entra automaticamente no chat (`mesclarToolsIa` em `/api/ia-consultora`).
5. Cartões de confirmação / resultado / desfazer já estão em `ToolCardView`.

## Travas (sempre no servidor)

- **Permissão**: `office_roles.permissoes` + `member_permission_overrides` via `carregarPermissoesUsuario`.
- **Confirmação**: apagar / alterar / consumir cota → `chat_acoes_pendentes` (token 10 min, uso único) + cartão Confirmar/Cancelar.
- **Pedido do usuário**: se a última mensagem não pediu a ação, força confirmação.
- **Injeção**: anexos/documentos vão como `<<<DADOS>>>…<<</DADOS>>>`; ordens no documento → aviso e não executa.
- **Rate limit**: máx. 20 ações/minuto/usuário.
- **Log**: `chat_acoes_log` (entrada sanitizada, sem CPF completo / laudo). Desfazer 10 min se `reversivel`.

## Exemplo: `consultar_meu_plano`

- Grupo: `lib/chat-acoes/acoes/app.ts`
- Somente leitura; sem confirmação; sem cota; sem permissão especial
- Handler: `obterResumoCota` (mesma fonte de Meu plano / `/api/consumo`)
- Resposta: plano + petições/mensagens/anexos/contratos usados vs limite + link `/assinatura`

## Após aplicar a migration

Se `database.types.ts` for regenerado pelo CLI, as tabelas `chat_acoes_log` e `chat_acoes_pendentes` já estão documentadas na migration; regenere com o fluxo usual do projeto após colar o SQL no Supabase.
