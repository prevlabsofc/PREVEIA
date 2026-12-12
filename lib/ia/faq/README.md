# FAQ do chat (F4-07 / PROMPT S)

Respostas revisadas usadas **antes** de chamar o modelo no `/api/ia-consultora`, quando a similaridade for muito alta.

## Embedding vs textual

**Escolha: busca textual com ranking (pg_trgm).**

Motivo: o repositório não habilita `pgvector` (sem colunas `vector` nem migrations anteriores com embedding). Já há padrão `pg_trgm` na base jurídica. Matching no SQL via `ia_faq_buscar_similares` + re-score no app (`scoreTextual`). Limiar alto evita respostas erradas.

## Aplicar no Supabase

1. Cole no SQL Editor o arquivo:
   `_COPIAR_NO_SUPABASE_20261221_S_faq.sql`
2. Não use `supabase db push` neste fluxo.

## Cadastrar as 20 primeiras perguntas

1. Entre em `/admin` como Super Admin.
2. Menu **Sistema → FAQ do chat**.
3. Para cada pergunta:
   - **Pergunta canônica** (forma oficial)
   - **Variações** (uma por linha — enunciados alternativos)
   - **Resposta revisada** (texto humano, com fontes se aplicável)
   - **Fonte** (opcional): item da base jurídica
   - Status: comece em `rascunho` → revise → **Salvar e marcar revisado** → mude para `vigente`
4. Preencha `validade_ate` se a resposta depender de lei/valor que muda no ano.
5. Sugestão das 20 primeiras: carências por benefício, idades mínimas, salário mínimo/teto do ano, prazo de recurso administrativo, documentos típicos por benefício, regras de rural/especial, etc. — sempre alinhadas a itens vigentes da base jurídica.

## Limiar

- Env: `FAQ_SIMILARIDADE_LIMIAR` (0–1). Default **0.82** (muito alto).
- Código: `lib/ia/faq/config.ts` (`limiarSimilaridadeFaq`).
- Na dúvida, o chat responde normalmente (não força FAQ).

## Fluxo no chat

1. Consome 1 mensagem na cota (já existente).
2. Se a pergunta fala de cliente/CPF/documento da conversa → **pula FAQ**.
3. Busca FAQ vigente (revisada, não vencida; fonte da base não revogada).
4. Se similaridade ≥ limiar → injeta a resposta como base para o Haiku **ajustar** ao enunciado.
5. Registra `meta.origem_faq` em `ia_usage` e incrementa `usos_count`.

## Conhecimento fixo (cache)

Carências, idades e valores do ano vêm dos itens **vigentes** tipo `valor` (`regra.*` / `valor.*`) e entram no bloco **cacheável** do system prompt (`montarSystemComCache1h`).
