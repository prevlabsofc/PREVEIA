# Fluxo de cadastro — escolha de atuação

Etapa `/onboarding` (“Como você atua?”). O advogado escolhe **Autônomo** ou **Escritório** e entra no `/dashboard`. Não há formulário de CNPJ, endereço ou plano nessa tela. Nome, OAB e endereço ficam para Configurações.

## O que o clique faz

- Sem escritório ainda: `criarEscritorioParaDono` → RPC `salvar_escritorio`.
- Escritório já criado no registro: `aplicarTipoAtuacao` → o mesmo RPC, só com o tipo escolhido.
- A página **não** chama o RPC ao abrir. O efeito de carga só lê `lawyers` / `offices` e, se a etapa já foi concluída, manda para o dashboard.

Autônomo grava o nome da pessoa como nome do escritório. Escritório grava “Escritório de {nome}”, editável depois.

## Causa do HTTP 400 em `salvar_escritorio`

Assinatura vigente (`supabase/migrations/20270108_D_sobre_escritorio.sql`, repetida em `20270316_recompilar_salvar_escritorio.sql`):

```sql
salvar_escritorio(p_dados jsonb) returns public.offices
```

O cliente envia exatamente isso (`lib/salvar-escritorio.ts`):

```ts
supabase.rpc('salvar_escritorio', { p_dados })
```

Não é parâmetro ausente, nome divergente nem tipo errado no JSON. As chaves do objeto (`nome`, `tipo_atuacao`, `onboarding_escritorio_concluido`, endereço, e-mail, telefone, `team_name`) são as que a função lê.

O PostgREST transforma exceção da função em **HTTP 400**. A mensagem genérica “Não foi possível salvar o escritório” vinha de `mensagemErroSalvarEscritorio`, que devolvia o texto padrão para qualquer erro técnico — inclusive quando a mensagem do Postgres contém a palavra “function”.

A ordem das migrations explica o 400 mais provável:

| Migration | Efeito |
| --- | --- |
| `20270108_D` | `create or replace function salvar_escritorio(...) returns public.offices` |
| `20270112` | adiciona `tipo_atuacao` e `onboarding_escritorio_concluido` **sem** recriar a função |
| `20270113` | adiciona `herda_modelos_matriz` e `herda_checklists_matriz` **sem** recriar a função |
| `20270116` | adiciona `descricao_curta` **sem** recriar a função |

`RETURN v_office` e `UPDATE ... RETURNING * INTO v_office` usam o rowtype de `offices`. Com o plano da função anterior às colunas novas, o Postgres responde **SQLSTATE 42804** (`structure of query does not match function result type`). O PostgREST entrega isso como HTTP 400.

O relato do navegador não trouxe o campo `code` do JSON. 42804 é a causa compatível com essa ordem. Check (`23514`), NOT NULL (`23502`) ou cast (`22P02`) também sairiam como 400; o front agora traduz esses códigos em português. O `console.error` `[salvar_escritorio]` mostra `code` e `message` para confirmar.

### O que aplicar no banco (não foi aplicado daqui)

Colar no SQL Editor do Supabase, **sem** CLI contra o remoto:

`supabase/migrations/_COPIAR_NO_SUPABASE_20270316_recompilar_salvar_escritorio.sql`

Espelho versionado: `supabase/migrations/20270316_recompilar_salvar_escritorio.sql`. O corpo é o mesmo de `20270108_D`; só recompila a função. Enquanto isso não for colado, o clique pode continuar recebendo 400 com a mensagem de cadastro desatualizado no servidor.

## Por que o botão não enviava nada

No código anterior de `app/onboarding/page.tsx`, o efeito de carga chamava `criarEscritorioParaDono` quando não havia `office_id` ou a linha de `offices` não vinha no `select`. Se o RPC respondia 400, o efeito dava `return` **antes** de `setMeId` / `setOfficeId`. O “Continuar” chamava `concluir`, que fazia `if (!officeId || !meId) return` sem novo pedido e sem mensagem extra.

Varredura estática (HEAD e working tree) de `app/onboarding`, `app/escolha`, `app/convite`, `app/aceite`, `app/(auth)/registro`, `DashboardAppLayout`, `CadastroIncompletoProvider` e helpers do RPC: **nenhum** `const`/`let` lido antes da declaração no mesmo bloco. O `ReferenceError: Cannot access 't' before initialization` do chunk minificado **não** corresponde a um símbolo do onboarding. O `[http] erro HTTP` sai de `lib/http.ts` (`fetchJson`); o RPC do Supabase não passa por essa função.

## Outras telas

`/escolha`, `/convite/[codigo]`, `/aceite/[token]` e `/registro` não tinham o mesmo uso antes da declaração. Nenhuma delas chama `salvar_escritorio` ao montar, exceto o registro e o OAuth Google, que criam o escritório **depois** do cadastro (não ao abrir `/onboarding`).
