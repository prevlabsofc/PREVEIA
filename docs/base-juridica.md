# Base jurídica verificada (F3-03 / F3-04)

Estrutura para **cadastrar e revisar** citações legais/jurisprudenciais usadas nas petições. O código **não inventa** artigos, súmulas, temas ou valores — o conteúdo entra só pela revisão humana (Super Admin / Fernando).

## O que existe

| Peça | Função |
|------|--------|
| `base_juridica_itens` | Cadastro (tipo, identificador, ementa, fonte, vigência, status) |
| `base_juridica_citacao_decisoes` | Log Manter / Remover / Substituir quando a citação não está na base |
| `lib/base-juridica` | `buscarItens`, `obterPorIdentificador`, `itensVigentes`, `verificarCitacoes` |
| `/admin` → **Base jurídica** | CRUD, import CSV, marcar revisado, alertas 30 dias |
| Editor / petição | Destaque amarelo + decisão quando a citação não está **vigente** |

Migration: `supabase/migrations/20261218_K_base_juridica.sql`  
Cópia para o SQL Editor: `_COPIAR_NO_SUPABASE_20261218_K_base_juridica.sql`  
**Não** rode `supabase db push` neste fluxo — cole a cópia no Dashboard.

## Status dos itens

| Status | Uso |
|--------|-----|
| `rascunho` | Acabou de cadastrar/importar — **revisar** antes de publicar |
| `vigente` | Entra na verificação automática de citações |
| `revogado` | Histórico; não valida citações novas |

Import CSV **sempre** força `rascunho` (mesmo se a coluna vier como vigente).

## Como cadastrar (painel Admin)

1. Entre em `/admin` como Super Admin (`lawyers.is_super_admin`).
2. Menu **Sistema → Base jurídica**.
3. Preencha:
   - **Tipo:** lei, artigo, sumula, tema, instrucao_normativa, portaria, valor
   - **Identificador** (forma canônica), exemplos de *formato* (preencha com dados reais após consulta à fonte oficial):
     - `Lei 8.213/1991, art. 25, II`
     - `Súmula 149 STJ`
     - `Tema 1.007 STJ`
     - `IN INSS 77/2015`
   - **Ementa** curta, **fonte** (URL oficial), vigência início/fim
   - **Status:** comece em `rascunho`
4. **Salvar** — ou **Salvar e marcar revisado hoje** (preenche `revisado_em` / `revisado_por`).
5. Só depois da checagem na fonte oficial, mude o status para **vigente**.

## Importar CSV

Cabeçalho:

```text
tipo,identificador,ementa,fonte_url,vigencia_inicio,vigencia_fim,status,observacoes
```

Cole no campo Importar CSV do painel. Itens entram como rascunho com observação `rascunho — revisar (import CSV)`.

## Revisão periódica

O painel alerta itens:

- com **vigência fim** no passado, ou
- **sem revisão** há mais de **30 dias** (`revisado_em` / `updated_at`).

Fluxo sugerido: abrir o item → conferir a fonte oficial → **Salvar e marcar revisado hoje** (e ajustar status se revogou).

## Verificação nas petições

1. O texto é varrido em busca de Lei/Decreto (+ art./inciso), Súmula, Tema, IN/Portaria INSS.
2. Cada citação é normalizada e comparada aos itens **vigentes**.
3. Se **não** houver match:
   - trecho em destaque amarelo;
   - aviso: *Não encontrei esta citação na base verificada. Pode estar desatualizada ou incorreta.*;
   - pergunta: *Deseja manter e prosseguir mesmo assim?*
   - ações: **Manter** | **Remover** | **Substituir por citação verificada** (busca só vigentes).
4. A decisão é gravada em `base_juridica_citacao_decisoes`.

## RLS

- **Leitura** de itens: qualquer usuário autenticado.
- **Escrita** de itens: só Super Admin (`public.is_super_admin()`).
- **Decisões:** o próprio usuário insere; Super Admin lê todas.

## API útil

- `GET /api/base-juridica?q=&status=&tipo=`
- `POST/PUT/DELETE /api/base-juridica` (admin)
- `POST /api/base-juridica/importar` (admin, CSV)
- `POST /api/base-juridica/verificar` `{ texto }`
- `POST /api/base-juridica/decisao` `{ citacao, decisao, document_id? }`

## FAQ do chat (F4-07)

Itens vigentes tipo `valor` / `regra.*` alimentam o bloco cacheável do chat (carências, idades, valores do ano).  
FAQ revisada: tabela `ia_faq` — ver `lib/ia/faq/README.md` e `_COPIAR_NO_SUPABASE_20261221_S_faq.sql`.
