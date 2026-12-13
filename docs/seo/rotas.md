# Rotas — SEO / GEO / AEO (Marple)

Domínio canônico: `https://marple.com.br` (sem www).

## Home em Client Component

`app/page.tsx` era `'use client'` (hero, tema, Framer Motion). O conteúdo visual foi extraído para `components/landing/LandingHome.tsx` **sem mudança de layout**, só:

- fundo `paginainicial.webp` / `paginainicial2.webp` no lugar dos PNG;
- um link discreto no rodapé para `/perguntas-frequentes`.

O wrapper server `app/page.tsx` importa `<SeoLanding />` (JSON-LD + HTML real com h2/h3 e links). O **h1 único** da home continua o da landing (SSR do Client Component). Relatado para o redesign não apagar o SeoLanding.

## Imagens em `/public`

Referenciadas agora: `logo.png`, `paginainicial.webp`, `paginainicial2.webp`.

Candidatos a remoção (PNG duplicados, não referenciados no código após o ajuste):

- `public/paginainicial.png`
- `public/paginainicial2.png`
- `public/hero-bg.png`
- `public/hero-bg-light.png`

WebP correspondentes (manter): `hero-bg.webp`, `hero-bg-light.webp`, `paginainicial.webp`, `paginainicial2.webp`.

Outros PNG sem uso no app (candidatos): `public/1.png`, `public/ionsdasidn.png`. **Não apagados.**

## Preços

Valores Autônomo R$ 97, Pequeno R$ 210, Médio R$ 379, Enterprise R$ 997 existem em `lib/planos/limites.ts` e no checkout **privado**. **Não** estão na landing pública. Schema `offers` e FAQ de valores omitidos. `// TODO-INTEGRACAO`.

## Peças (catálogo real)

Fonte: `lib/agentes/catalogo.ts` (`GRUPOS_AGENTES`). Listadas na página do gerador previdenciário.

## Parent organization

Termos e Política citam **Prev Labs**. JSON-LD `parentOrganization` incluído.

## sameAs

Não há perfil oficial LinkedIn/Instagram do Marple no repositório (só campo `linkedin_url` do advogado). `sameAs` omitido. `// TODO-INTEGRACAO`.

## Grep “melhor”

A **pergunta** da FAQ `Qual a melhor IA para advogado previdenciário?` contém “melhor”. A **resposta** não afirma que o Marple é o melhor. Esperado um match em `lib/seo/faq.ts`.

## Tabela pública

| rota | público | palavra-chave principal | sitemap | llms.txt | noindex |
| --- | --- | --- | --- | --- | --- |
| `/` | home | Marple | sim | sim | não (prod) |
| `/ia-para-advogados` | geral | IA para advogados | sim | sim | não (prod) |
| `/gerador-de-peticoes-com-ia` | geral | gerador de petições com IA | sim | sim | não (prod) |
| `/software-juridico-para-advogados` | geral | sistema jurídico para advogados | sim | sim | não (prod) |
| `/gerador-de-contratos-e-honorarios` | geral | gerador de contrato de honorários | não (flag) | não (flag) | sim até flag |
| `/ia-para-advogado-previdenciario` | específico | IA para advogado previdenciário | sim | sim | não (prod) |
| `/gerador-de-peticoes-previdenciarias-com-ia` | específico | gerador de petições previdenciárias com IA | sim | sim | não (prod) |
| `/software-para-advogado-previdenciario` | específico | software para advogado previdenciário | sim | sim | não (prod) |
| `/contrato-de-honorarios-e-procuracao-previdenciario` | específico | contrato de honorários previdenciário | não (flag) | não (flag) | sim até flag |
| `/perguntas-frequentes` | faq | perguntas frequentes Marple | sim | sim | não (prod) |
| `/sobre` | marca | o que é o Marple | sim | sim | não (prod) |
| `/termos` | legal | termos de uso | sim | sim | não (prod) |
| `/privacidade` | legal | política de privacidade | sim | sim | não (prod) |

Justificativa dos “não” em sitemap/llms: `SEO_PAGINA_CONTRATOS_PUBLICADA = false` (`lib/seo/flags.ts`). `// TODO-VALIDAR` Fernando.

Previews (`VERCEL_ENV !== 'production'`): `robots` noindex no layout raiz.

## Classificação PÚBLICA / PRIVADA

### Pública (indexável em produção)

`/`, `/termos`, `/privacidade`, `/sobre`, `/perguntas-frequentes`, páginas-alvo gerais e específicas (contratos só com flag).

`/cartilha/[token]`: **PRIVADA** (token, conteúdo de cliente). Não é artigo institucional.

`/advogados` e `/advogado/[slug]`: páginas de diretório com dados de contato. Tratadas como **PRIVADA** (noindex + disallow) — PII.

`/registro`, `/login`, `/recuperar`, `/redefinir`: **PRIVADA** (auth). CTA aponta para `/registro` sem indexar.

### Privada (noindex + robots disallow)

Grupos e prefixos: `(dashboard)` e rotas de menu (`/dashboard`, `/ia`, `/clientes`, `/documentos`, `/agentes`, `/configuracoes`, `/escritorio`, `/assinatura`, `/indique`, `/institucional`, `/contratos`, `/analise-previdenciaria`, `/prazos`, `/modelos-prontos`, `/modelos`, `/editor`, `/tarefas`, `/equipe`, `/blog`, `/newsletter`, `/processos`, `/suporte`, `/controladoria`, `/chat`, `/financeiro`, `/ferramentas`, `/honorarios`, `/jurisdicao`, `/usuarios`), `(admin)`, `(checkout)`, `/portal`, `/convite`, `/aceite`, `/documento`, `/onboarding`, `/escolha`, `/r/`, `/auth`, `/api/`, `/dev`, `/whatsapp`, `/lembretes`, `/cartilha`, `/advogado`, `/advogados`.
