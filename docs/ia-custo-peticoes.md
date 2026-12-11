# Redução de custo de IA — petições e documentos

Referência de preços: `lib/ia/models.ts` — **Claude Sonnet** (~`MODELO_PRINCIPAL`) **US$ 3 / 1M input** e **US$ 15 / 1M output**; cotação **USD_PARA_BRL = 5,7**.

Fórmula estimada (sem cache):

`custo_R$ = ((input/1e6)×3 + (output/1e6)×15) × 5,7`

## Cenário ANTES (petição inteira no Sonnet)

Pressupostos típicos por geração em `/api/gerar-documento`:

| Item | Tokens aprox. |
|------|----------------|
| System prompt (regras + advogado) | 4 500 input |
| JSON do formulário / caso | 2 500 input |
| Saída (petição completa) | 9 000 output |
| **Total** | **~7 000 input + ~9 000 output** |

Custo por petição:

- USD ≈ `(7000/1e6)×3 + (9000/1e6)×15` ≈ **0,156**
- **R$ ≈ 0,89** por peça (só modelo; título Haiku e continuações `max_tokens` somam margem extra)

### Cinco petições típicas (ANTES)

| # | Tipo (agente) | Input est. | Output est. | USD est. | R$ est. |
|---|----------------|------------|-------------|----------|---------|
| 1 | Aposentadoria por idade | 7 000 | 9 000 | 0,156 | 0,89 |
| 2 | BPC/LOAS | 7 500 | 9 500 | 0,165 | 0,94 |
| 3 | Auxílio-doença | 7 000 | 8 500 | 0,149 | 0,85 |
| 4 | Pensão por morte | 7 200 | 9 200 | 0,160 | 0,91 |
| 5 | Revisão da vida toda | 8 000 | 10 000 | 0,174 | 0,99 |
| | **Lote (5)** | | | **~0,80** | **~4,58** |

## Cenário DEPOIS (híbrido — só 3 blocos variáveis)

Blocos fixos (endereçamento, qualificação, fundamentação padrão, pedidos base, fecho) montados localmente em `lib/peticoes/hibrida.ts` + `gerar-hibrida.ts`.

IA: um único call Sonnet, `max_tokens ≈ 2500`, JSON com `sintese_fatos`, `argumentacao_especifica`, `ajustes_pedidos`.

| Item | Tokens aprox. |
|------|----------------|
| System + instrução JSON (cacheável) | 1 200 input |
| Dados do caso (user) | 2 500 input |
| Saída JSON + texto dos 3 blocos | 1 800 output |
| **Total** | **~3 700 input + ~1 800 output** |

Custo por petição híbrida:

- USD ≈ `(3700/1e6)×3 + (1800/1e6)×15` ≈ **0,038**
- **R$ ≈ 0,22** por peça

### Mesmas cinco petições (DEPOIS — híbrido)

| # | Tipo | Input est. | Output est. | USD est. | R$ est. |
|---|------|------------|-------------|----------|---------|
| 1 | Aposentadoria por idade | 3 700 | 1 800 | 0,038 | 0,22 |
| 2 | BPC/LOAS | 4 000 | 2 000 | 0,042 | 0,24 |
| 3 | Auxílio-doença | 3 700 | 1 700 | 0,037 | 0,21 |
| 4 | Pensão por morte | 3 800 | 1 850 | 0,039 | 0,22 |
| 5 | Revisão da vida toda | 4 200 | 2 100 | 0,044 | 0,25 |
| | **Lote (5)** | | | **~0,20** | **~1,14** |

## Contratos e procuração

| Modo | IA | Custo típico |
|------|-----|----------------|
| Modelo fixo (`gerarContratoPorModelo` / `gerarProcuracaoPorModelo`) | **nenhum** | **R$ 0** |
| Personalizar com IA (`/api/personalizar-documento`) | Sonnet no rascunho + instruções | ~2 500 in + ~3 500 out → **~R$ 0,34** |
| Petição — ajuste de trecho (`peticao_trecho`) | Sonnet, `max_tokens` 1200 | ~800 in + ~400 out → **~R$ 0,05** |

## Economia resumida (5 petições)

| | R$ total (5 peças) | vs. antes |
|--|---------------------|-----------|
| Antes (Sonnet documento inteiro) | ~4,58 | — |
| Depois (híbrido) | ~1,14 | **~75% menos** |

> Valores são ordens de grandeza para planejamento; o painel Admin (`ia_usage`) registra tokens reais por `acao` (`peticao`, `peticao_hibrida`, `peticao_trecho`, `contrato_ia`, etc.).

## Onde está no código

- Híbrido: `lib/peticoes/hibrida.ts`, `lib/peticoes/gerar-hibrida.ts`, ramo em `app/api/gerar-documento/route.ts`
- Contrato/procuração sem IA: `app/(dashboard)/contratos/page.tsx`, modelos em `lib/contratos/`
- Personalização opcional: `app/api/personalizar-documento/route.ts`
- Trecho: `app/api/peticao-ajustar-trecho/route.ts` + `components/peticao/PeticaoRichEditor.tsx`