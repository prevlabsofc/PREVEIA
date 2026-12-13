# Navegação do painel (pós reestruturação B)

## Princípios

- **Menu lateral** = navegação principal, com seções recolhíveis: Trabalho, Clientes e documentos, Escritório, Conta.
- **Topo** = busca, tema, notificações e menu do perfil (sem duplicar itens do lateral).
- Rotas antigas **redirecionam**; funcionalidade preservada.

## Menu lateral: item antigo → novo lugar

| Antes (menu / topo / Mais) | Agora |
| --- | --- |
| Dashboard (topo) | **Trabalho → Início** (`/dashboard`) |
| Marple IA (topo) | **Trabalho → Marple IA** (`/ia`) |
| Petição (`/agentes`) | **Trabalho → Gerar peça** → aba Fluxos (`/gerar-peca?tab=fluxos`) |
| Modelos (`/modelos`) | **Trabalho → Gerar peça** → aba Meus modelos |
| Modelos Prontos | **Trabalho → Gerar peça** → aba Modelos prontos |
| Documentos | **Trabalho → Meus documentos** (`/documentos`) |
| Itens do menu **Mais** (topo) | Mesmos destinos nas seções do lateral |
| Menu **Mais** (mobile) | **Menu** abre o lateral completo |
| Escritório (sem office ativo) | Oculto no menu; `/escritorio` → `/institucional` |

## Gerar peça — abas

| Aba | Conteúdo anterior | Redirect |
| --- | --- | --- |
| `fluxos` | `/agentes` (Petição / agentes) | `/agentes` → `/gerar-peca?tab=fluxos` |
| `meus-modelos` | `/modelos` + criar agente com modelo | `/modelos` → `?tab=meus-modelos` |
| `modelos-prontos` | `/modelos-prontos` | `/modelos-prontos` → `?tab=modelos-prontos` |

Detalhe e edição de um modelo (`/modelos/[id]`, `/modelos/novo`) **não** mudaram.

## Meus documentos

| Rota | Observação |
| --- | --- |
| `/documentos` | Nome no menu: **Meus documentos** |
| `/meus-documentos` | Redirect para `/documentos` |

## Institucional vs Configurações

| Área | Comportamento |
| --- | --- |
| Institucional → etapa **Advogado** | Resumo + link **Editar em Meus dados** |
| Configurações → **Meus dados** (`?tab=pessoal`) | Formulário canônico; `marple:profile-updated` ao salvar |

## Configurações — abas antigas → grupo

| Aba (`?tab=` / `#âncora`) | Grupo |
| --- | --- |
| `pessoal` | Conta |
| `seguranca` | Conta |
| `notificacoes` | Conta |
| `profissional` | Profissional e escritório |
| `escritorio` | Profissional e escritório |
| `assinatura` | Profissional e escritório |
| `documentos` | Documentos e IA |
| `ia` | Documentos e IA |
| `armazenamento` | Documentos e IA |
| `privacidade` | Privacidade e plano |
| `plano` | Privacidade e plano |
| `modulos` | Módulos e personalização |
| `personalizacao` | Módulos e personalização |

Links `?tab=` e hashes `#tab` continuam selecionando a aba correspondente.

## Marple IA (`/ia`)

Na rota `/ia`, o menu lateral inicia **recolhido** (só ícones). Ao sair da tela, o estado anterior do usuário é restaurado.

## Admin / permissões

- **Painel Admin** (`/admin`) e rotas `/admin/*` inalteradas (super admin).
- Controladoria e Financeiro seguem as mesmas regras de permissão no lateral.

## TODO-INTEGRACAO (navegação)

- `components/layout/DashboardAppLayout.tsx`: critério `temEscritorioOperacional` usa `officeScope.currentOffice`; alinhar se o produto exigir mostrar Escritório antes do primeiro office persistido.