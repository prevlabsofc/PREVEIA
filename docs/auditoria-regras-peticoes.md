# Auditoria — regras de elegibilidade de petições

> Gerado antes do motor `lib/peticoes/regras-elegibilidade.ts` (Tarefa REGRAS-PETICOES).
> Fonte de agent_types: `lib/agentes/catalogo.ts` (31 agentes).
> Schema: `docs/schema-producao.md` + `lib/supabase/database.types.ts`.
> **Não inventar conteúdo jurídico.** Sugestões jurídicas ficam com `validado_por_fernando=false`.

## Escopo coberto

- Catálogo `GRUPOS_AGENTES` (7 grupos, **31** `agent_type`).
- Formulários: `FormularioSmRural`, `FormularioAgenteGenerico`, chat `PeticaoFormStepView` / `validarFormularioSm` / `revisarDadosPeticao`.
- Geração: `lib/peticao/gerar-documento-server.ts`, chat `lib/chat-acoes/peticoes/gerar.ts`.
- Regressão: `peticao_regressao_casos` / `lib/fixtures/regressao-casos.ts`.
- Auditoria: tabela existente `audit_logs` (`lawyer_id`, `lawyer_name`, `action`, `resource`, `details`) — **sem migration**.
- Tarefa SEXO-SM: bloqueio já existia em `lib/agentes/salario-maternidade-sexo.ts` (form + API + chat). Reaproveitado como **primeira regra** do motor (`sm-sexo-beneficiaria-feminina`); exceção art. 71-A/71-B continua **desligada** (`SM_PERMITE_MASCULINO_CASOS = []`).

## Naming

Todos os keys abaixo existem em `lib/agentes/catalogo.ts`. Não há divergência de slug no catálogo; geração aceita a chave literal via `resolverAgentType`.

## Tabela por agent_type

| agent_type | campos que o formulário pede | validações que já existem | limitações que FALTAM (sugestão) | classificação (objetiva / jurídica) | dúvida para o Fernando |
|---|---|---|---|---|---|
| `salario-maternidade-rural` | Cliente (nome, CPF, sexo, nasc., estado civil, profissão, endereço, UF, subseção, OAB); criança (nome, nasc., CPF opcional, sexo); período rural; NB; DER/requerimento; indeferimento; motivo INSS; provas; contexto | `validarFormularioSm({rural:true})`: CPF dígito/repetido, datas não futuras, req. ≥ nasc−28d, ind. ≥ req., período texto, sexo obrigatório, endereço/subseção; aviso prescrição quinquenal; `revisarDadosPeticao` (subseção×município, profissão×benefício, carência) | Bloqueio sexo masculino (SEXO-SM); data parto/adoção obrigatória coerente; aviso carência 10 meses; criança nascida antes do início de atividade; DER após hoje; nascimento autora futura | **objetiva** (sexo SM, CPF, datas cruzadas/futuras) + **jurídica** (carência, qualidade SE) | Confirmar se bloqueio masculino SM fica permanente até ligar 71-A/71-B? Carência rural: aviso ou bloqueio após validação? |
| `salario-maternidade-ci` | Genérico + bloco SM (sexo, filho, período, NB, datas, motivo) — **sem** endereço/subseção rural obrigatórios do form rural | `validarFormularioSm` sem rural (filho/datas/sexo/período); CPF sem checagem forte se não rural | Mesmo bloqueio sexo SM; CPF obrigatório válido; data parto; carência CI (aviso); campos vazios → "______________" | objetiva (sexo, CPF, datas) + jurídica (carência CI) | Carência CI: quantos meses sinalizar no aviso? |
| `salario-maternidade-facultativa` | Idem CI (FormularioAgenteGenerico + isSm) | Idem CI | Idem CI + aviso carência facultativa | objetiva + jurídica | Facultativa baixa renda: exigir comprovação de baixa renda no form? |
| `salario-maternidade-clt` | Idem CI (recurso INSS) | Idem CI | Sexo SM; datas; NB; aviso vínculo CLT/carência | objetiva + jurídica | SM CLT no catálogo é “Recurso” — exigir decisão administrativa obrigatória? |
| `apos-idade-rural-mulher` | Genérico: nome, CPF, OAB/jurisdição, anexos, contexto (**sem** campos de idade/sexo/DER dedicados) | Quase nada além de nome manual; CPF só se preenchido em `revisarDadosPeticao` | Sexo coerente com agente (mulher); idade ≥ 55 (aviso jurídico); DER; nascimento; período rural início/fim; atividade antes de idade plausível | objetiva (datas/CPF) + jurídica (idade 55, carência rural) | Idade 55 mulher rural: aviso até validar, depois bloqueio? Exigir sexo feminino no cadastro? |
| `apos-idade-rural-homem` | Idem genérico | Idem | Sexo masculino; idade ≥ 60 (aviso); DER; período rural | objetiva + jurídica | Idade 60 homem rural — mesmo tratamento da mulher? |
| `apos-rural-pescador` | Genérico | Idem | Idade por sexo (aviso); atividade pesca; período; DER | objetiva + jurídica | Pescador artesanal: idade mínima = rural comum (55/60)? |
| `apos-rural-garimpeiro` | Genérico | Idem | Idade por sexo; período extrativismo/garimpo; DER | objetiva + jurídica | Garimpeiro segue regra de idade rural? |
| `apos-tempo-contribuicao` | Genérico | Idem | Tempo TC / regras de transição (aviso); DER; sexo se relevante à transição | objetiva (datas/CPF) + jurídica (TC/transição EC 103) | Quais regras de transição sinalizar sem inventar tese? |
| `apos-idade-urbana` | Genérico | Idem | Idade 65H/62M (aviso); sexo; DER; carência urbana | objetiva + jurídica | Confirmar 65/62 pós-EC 103 como texto do aviso |
| `apos-especial-insalubridade` | Genérico | Idem | Tempo especial; PPP/LTCAT (aviso docs); DER | objetiva + jurídica | Tempo mínimo especial (15/20/25) — só aviso? |
| `apos-invalidez` | Genérico | Idem | DII obrigatória; aviso DII anterior à filiação; DER | objetiva (DII presente/não futura) + jurídica (qualidade/carência invalidez) | Exigir DII no form antes de gerar? |
| `auxilio-incapacidade` | Genérico | Idem | DII obrigatória; DII não futura; aviso DII < filiação; DER | objetiva + jurídica | Auxílio-acidente separado ou mesmo agente? |
| `bpc-deficiencia` | Genérico | Idem | Renda familiar + núcleo (faltam campos); aviso renda per capita > critério; deficiência | objetiva (CPF/datas) + jurídica (renda ¼ SM — confirmar critério atual) | Critério de renda BPC atual para o aviso? Exigir campos de núcleo no form? |
| `bpc-idoso` | Genérico | Idem | Idade ≥ 65 (aviso); renda/núcleo; DER | objetiva + jurídica | 65 anos: aviso ou bloqueio após validação? |
| `pensao-morte-rural` | Genérico | Idem | Data óbito obrigatória; vínculo dependente; aviso dependente nascido após óbito; qualidade instituidor rural | objetiva (óbito presente/não futuro; nasc. após óbito) + jurídica (classe de dependência) | Quais vínculos exigir no form (cônjuge/filho/pais)? |
| `pensao-morte-urbano` | Genérico | Idem | Idem pensão rural (urbano) | objetiva + jurídica | Idem rural |
| `revisao-beneficio` | Genérico | Idem | NB; DIB; tese de revisão (aviso); datas | objetiva (NB/DIB se informados) + jurídica (tese teto etc.) | Lista fechada de teses de revisão permitidas? |
| `recurso-crps` | Genérico | Idem | Decisão recorrida; prazo recurso (aviso jurídico) | objetiva (datas) + jurídica (prazo CRPS) | Quantos dias de prazo sinalizar? |
| `recurso-trf` | Genérico | Idem | Sentença; prazo apelação (aviso) | objetiva + jurídica | Prazo apelação JEF/vara? |
| `recurso-stj` | Genérico | Idem | Acórdão; cabimento REsp (aviso — não inventar) | objetiva + jurídica | Só aviso genérico “confira cabimento”? |
| `recurso-tnu` | Genérico | Idem | Divergência JEF (aviso) | objetiva + jurídica | Exigir indicação dos acórdãos paradigmas? |
| `requerimento-inss` | Genérico (documento adm.) | Quase nenhuma | Benefício pretendido; DER; campos mínimos do requerente | objetiva (CPF/datas) + jurídica (baixa — admin) | Tratar documentos adm. no mesmo motor de petição? |
| `recurso-administrativo` | Genérico | Idem | Decisão; prazo (aviso) | objetiva + jurídica | Prazo recurso admin. INSS? |
| `pedido-reconsideracao` | Genérico | Idem | Decisão; prazo (aviso) | objetiva + jurídica | Existe prazo típico a sinalizar? |
| `carta-preposicao` | Genérico | Idem | Nome preposto; poderes | objetiva (nome/CPF se pedido) | Campos obrigatórios mínimos da carta? |
| `procuracao-inss` | Genérico | Idem | Outorgante; poderes; menor/a rogo (aviso se menor) | objetiva + jurídica (capacidade) | Cliente menor: bloquear ou só avisar procuração a rogo? |
| `contrato-honorarios-exito` | Genérico / fluxo contratos | Fora do núcleo petição SM | % êxito; partes; objeto | objetiva (partes) | Manter no motor de petição ou só contratos? |
| `contrato-honorarios-fixo` | Idem | Idem | Valor fixo; partes | objetiva | Idem |
| `declaracao-hipossuficiencia` | Genérico | Idem | Renda (aviso coerência) | objetiva + jurídica | Cruzar com BPC/renda do cliente? |
| `relatorio-audiencia` | Genérico | Idem | Data audiência não futura demais / não vazia | objetiva (data) | Campos mínimos do relatório? |

## Resumo quantitativo (pré-motor)

| Grupo | Qtd agent_types | Validação de form madura? |
|---|---|---|
| Salário-Maternidade | 4 | Sim (SM); rural mais completo |
| Aposentadoria Rural | 4 | Não (genérico) |
| Aposentadoria Urbana | 4 | Não |
| Auxílio e Benefícios | 5 | Não |
| Revisões e Recursos | 5 | Não |
| Documentos Administrativos | 5 | Não |
| Documentos do Escritório | 4 | Não |
| **Total** | **31** | — |

## Validações transversais já existentes

| Regra | Onde | Tipo atual |
|---|---|---|
| CPF dígito verificador + repetidos | `validarCpf` / SM rural obrigatório | bloqueio (só SM rural forte) |
| Data futura | `validarDataPeticao` | bloqueio (campos SM) |
| Req. vs nasc. criança (−28d) | `validarFormularioSm` | bloqueio SM |
| Indeferimento < requerimento | SM + `revisarDadosPeticao` | bloqueio |
| Prescrição quinquenal | `avisoPrescricaoQuinquenal` | aviso |
| Subseção × município | `revisarDadosPeticao` | aviso |
| Profissão × SM rural | `revisarDadosPeticao` | aviso |
| Sexo masculino SM | **ausente** (help permite homem) | a criar = **bloqueio objetivo** |
| Idade mínima benefícios | **ausente** | aviso jurídico |
| Renda BPC | **ausente** (+ campos faltam no form) | aviso jurídico |
| DII incapacidade | **ausente** | objetiva (exigir) / jurídica (filiação) |
| Óbito/prisão pensão-reclusão | **ausente** (não há auxílio-reclusão no catálogo) | objetiva |
| E-mail inválido | `validarEmail` (outros fluxos) | a reaproveitar no motor |
| CEP/UF incoerentes | autofill CEP; sem validação cruzada forte | sugestão objetiva leve |

## Lacunas de formulário (impacto “gerar vazio / ______________”)

Agentes **não-SM** usam `FormularioAgenteGenerico` com poucos campos. A IA preenche o resto — risco alto de placeholders. Prioridade sugerida de campos a pedir no form (ainda não implementados como UI dedicada; motor só sinaliza quando o dado existir ou faltar de forma objetiva):

1. DER / data_requerimento (quase todos benefícios)
2. data_nascimento do cliente
3. sexo (idade rural/urbana, SM)
4. data_parto / data_obito / DII conforme benefício
5. renda_familiar + qtd_nucleo (BPC)
6. motivo_indeferimento / NB

## Regressão

- Fixtures locais: `REG-SM-001`…`003` (ativos) + slots 004–030 inativos.
- CPFs de exemplo `000…` / `111…` / `222…` são **inválidos** pelo validador de dígito — ok para fixture estrutural; motor não deve barrar regressão estrutural que não passa por `avaliarRegrasElegibilidade` na geração IA.
- Script: `npx tsx scripts/rodar-regressao-peticao.ts` (sem IA).

## audit_logs (sem nova tabela)

Uso atual: `action: 'GERAR_PETICAO'`, `resource: 'documents'`, `details: { tipo }`.

Para “Gerar mesmo assim”: reutilizar insert com `action: 'PETICAO_AVISO_IGNORADO'`, `resource: 'peticao_regras'`, `details: { agent_type, regra_ids, mensagens }`.

## Playwright

Dependência `@playwright/test` existe; **não há** pasta `e2e/` / `tests/` nem config Playwright no repo. Arquivo de teste pronto deve ser criado documentando a lacuna.

## Decisões de implementação (pós-auditoria, sem aprovação Fernando)

1. **Bloqueios objetivos** ativos imediatamente (sexo SM, CPF inválido quando informado/obrigatório, datas futuras indevidas, fim < início, nascimento após fato, DER após hoje / antes do nascimento).
2. **Regras jurídicas** entram só como **aviso** (`validado_por_fernando=false`) + “Gerar mesmo assim”.
3. IA **não altera** texto jurídico — só sinaliza.
4. Mesma função `avaliarRegrasElegibilidade` no form, na API (422) e no chat.
