# Correções visuais (grupo A) — estabilidade, acessibilidade e acabamento

Data: 2026-03-13 (sessão de correções). Sem redesenho de Dashboard / Petição / landing.

## #1 — Erro de carregamento no Dashboard

### Causa
A página chamava `supabase.rpc('dashboard_resumo')` **sem argumentos** quando o escritório ativo era “todos” (`p_office_id` nulo). Existem **duas sobrecargas** no Postgres (`dashboard_resumo()` e `dashboard_resumo(uuid)`). O PostgREST não resolve a sobrecarga e a chamada falha (erro 300/400 típico de função ambígua / não encontrada), gerando a faixa “Não foi possível carregar”.

Se a migration `20261213_04a_rpc_dashboard_resumo` ainda não estiver aplicada no Supabase, a RPC também falha — nesse caso use o fallback da API e aplique o SQL `_COPIAR_NO_SUPABASE_20261213_04a_rpc_dashboard_resumo.sql`.

### Correção
- Sempre chamar `rpc('dashboard_resumo', { p_office_id: officeRpc })` (null explícito quando “todos”).
- Fallback para `GET /api/dashboard/metricas` se a RPC falhar.
- Removida a faixa de erro no topo; o erro fica **dentro do bloco de indicadores**, com “Tentar de novo”.

## #2 — Tela preta a cada troca de página

### Causa
1. Boot do `DashboardAppLayout` usava `LoadingGate` **fullScreen** com fundo fixo `#0A0A0A` (preto mesmo no tema claro), substituindo sidebar + topo.
2. O efeito de boot dependia de `pathname` e reexecutava a cada navegação.
3. `PageTransition` (`template.tsx`) iniciava com `opacity: 0`, deixando o conteúdo invisível sobre o fundo escuro do shell.

### Correção
- Boot: barra superior + skeleton na área de conteúdo com tokens `--bg-primary` / `--bg-card` (claro/escuro).
- `bootDone` persistido em `sessionStorage` (`marple:dash-boot`).
- Notices separados do boot (podem depender de `pathname`).
- `pageIn`: sem fade para opacity 0; só translate leve.
- Template com fundo `var(--bg-primary)`.

## #14 — Rótulos padronizados

| De | Para | Onde |
|----|------|------|
| Dashboard | Início | Lateral (`sidebarSections` → Trabalho → Início) |
| Ajustes | Configurações | Lateral (`sidebarSections` → Conta → Configurações) |

Já estavam / permaneceram corretos:
- Título da página `/configuracoes`: “Configurações”
- Menu do avatar: “Configurações”
- Mobile bottom nav: “Início”, “Configurações”

Nota: o topo deixou de exibir links primários “Dashboard/Ajustes” (outro agente removeu a barra de links do header nesta sessão). Os rótulos canônicos ficam na lateral.

## Demais itens

| Item | O que foi feito |
|------|-----------------|
| #8 | Etapas do Institucional sempre mostram `1, 2, 3…` (`step.number`), não a contagem de campos faltando |
| #9 | Selects de categoria/benefício só aparecem quando há opções; input de arquivo `sr-only` (não caixa branca) |
| #10/#11 | Jargão técnico (`{{variáveis}}`, DOCX, fila) atrás de “Detalhes técnicos”; aberto sem restrição para `papel_plataforma` / role `admin_conteudo` |
| #16 | Aba “+” renomeada para “Seções” (conteúdo: seções personalizadas do escritório) |
| #17 | Placeholder da busca em Documentos: “Buscar cliente, CPF ou processo”; campo mais largo (`max-w-xl`) |
| #19 | “Hoje” / “Usar data de hoje” viraram botões dourados claros de ação |
| #21 | `aria-label` em todos os links da lateral (e ícones `aria-hidden`); menu “Mais” e itens com nome acessível |
| #22 | Tokens `--text-secondary` / `--text-muted` com contraste AA; legendas mín. 13px via `--font-size-caption` |

## Migrations

- RPC dashboard: já existe `supabase/migrations/20261213_04a_rpc_dashboard_resumo.sql` + cópia `_COPIAR_NO_SUPABASE_…`. **Aplicar no SQL Editor se ainda não estiver em produção.**
- Nenhuma migration nova criada nesta tarefa.

## Conflitos evitados

- Preservado `robots` / `noindex` em `app/(dashboard)/layout.tsx` (agente SEO).
- Sem editar `app/escolha`, `app/onboarding` nem guards de redirect (agente cadastro).
- Sem redesenho visual de Dashboard / Petição / landing.
