# Auditoria LGPD (código)

> Resultado conferido no repositório em 13/12/2026. Textos jurídicos nas páginas e neste diretório são **minuta — validar com advogado antes de cobrar clientes**.
> Fonte de status operacional: `lib/lgpd/auditoria-status.ts` (tela ADM `/admin` → LGPD).
> Schema: `docs/schema-producao.md` (não havia `docs/schema-producao-atual.txt`).

| Item | Situação | Onde está no código | O que corrigir |
|------|----------|---------------------|----------------|
| 1. Termos e Política (dados, finalidade, IA, fornecedores, retenção, direitos, DPO, transferência) | ok | `app/(auth)/termos/page.tsx`, `app/(auth)/privacidade/page.tsx` | Validar minuta. Transferência Anthropic: TODO-VALIDAR termos do fornecedor. |
| 2. Lista de suboperadores (só os em uso) | ok | `docs/lgpd/suboperadores.md`, `/privacidade` §8 | Contratos com cada um (Kauã). |
| 3. Papéis + DPA no cadastro (versão/data/IP) | ok | Cadastro/convite + `/termos#dpa`; `lawyers.termos_versao` / `_em` / `_ip` | Minuta DPA. |
| 4. Aceite e reaceite por versão | ok | `lib/lgpd/termos.ts`, `ReaceiteTermosModal`, `GET/POST /api/lgpd/aceite-termos` | Conferir IP atrás de proxy. |
| 5. Retenção (`offices.retencao_anexos_meses`, avisos, cron, exclusão) | ok | `lib/lgpd/retencao.ts`, `/api/cron/retencao-lgpd` | Cron precisa estar agendado na Vercel. |
| 6. Direitos: apagar, exportar, corrigir, canal do titular | ok | `apagar-cliente`, `exportar-cliente`, ficha, `privacidade@marple.com.br` | Caixa do encarregado precisa existir. |
| 7. Log de acesso (visualização e download) | ok | `lgpd_acesso_documentos_log.acao`, `lib/lgpd/acesso.ts`, anexos do chat, documentos | Aplicar `20270109_LGPD2.sql` para persistir `acao`. |
| 8. Arquivos: URL assinada; buckets privados | ok | anexos, selfie, portal, armazenamento | Logos institucionais podem ser públicas. |
| 9. Memória da IA sem PII de cliente | ok | `sanitizarConteudoMemoria` (CPF, NB, e-mail, telefone, endereço, nome) | Heurística; testes com dados fictícios. |
| 10. Sentry/PostHog sem PII | ok | `sentry-scrub.ts`; PostHog mask + consentimento | Auditar painéis periodicamente. |
| 11. IA só via API; sem treino pelo Marple; prefs | parcial | `ia-consultora`, `ia_aprender` (default ligado, sanitizado), compartilhar default off | TODO-VALIDAR treino Anthropic. |
| 12. Portal: aceite, expiração, revogação | ok | `portal_cliente_links`, APIs portal | — |
| 13. Cookies: recusar não essencial; analytics após aceite | ok | `CookieBanner`, `lib/cookies/consent.ts` | Sentry tratado como essencial (erros). |
| 14. Incidentes | parcial | `docs/lgpd/incidentes.md` + registro em arquivo | Sem sistema de tickets no app. |
| 15. Backup e exclusão | ok | `docs/backup.md` — 7 dias de restore Supabase Pro | Dado apagado some do backup após o ciclo de 7 dias. |

## Para o advogado revisar (interpretação jurídica)

- Bases legais (contrato vs. legítimo interesse vs. consentimento) na Política.
- Texto do DPA e do termo de beta.
- RIPD (relatório de impacto) — minuta em `ripd.md`.
- Afirmações sobre transferência internacional e treino da Anthropic (hoje: TODO-VALIDAR).
- Prazos de resposta a titular e a incidente perante a ANPD.
- Se cookies de sessão + Sentry podem ser “essenciais” sem consentimento.

## Para o Kauã fazer

- Contratos / DPA com: Supabase, Vercel, Anthropic, Resend, Cloudflare, Asaas, InfinitePay, Stripe (se ainda ativo), Sentry, PostHog, Meta WhatsApp.
- Criar e monitorar a caixa **privacidade@marple.com.br** (encarregado).
- Agendar cron `retencao-lgpd` e aplicar `_COPIAR_NO_SUPABASE_20270109_LGPD2.sql`.
- Confirmar no painel Supabase a retenção de backup de 7 dias e buckets `selfies` / `conversation-attachments` privados.
