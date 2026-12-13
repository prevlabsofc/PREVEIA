# Suboperadores (minuta — validar com advogado antes de cobrar clientes)

Lista **somente** de serviços com código no repositório (13/12/2026).

| Fornecedor | Uso no Marple | Onde no código |
|------------|---------------|----------------|
| Supabase | Banco, Auth, Storage | clientes Supabase, buckets |
| Vercel | Hospedagem / Functions / Cron | `next.config.ts`, `app/api/cron` |
| Anthropic | API de IA | `ANTHROPIC_API_KEY`, `ia-consultora`, geração de peças |
| Resend | E-mail transacional | `RESEND_API_KEY`, webhooks |
| Cloudflare Turnstile | Desafio em login/cadastro/recuperar | `lib/seguranca/turnstile.ts` |
| Asaas | Assinatura/pagamento | `lib/pagamentos/asaas.ts`, webhook |
| InfinitePay | Pagamento | `app/api/webhook-infinitepay` |
| Stripe | Pagamento (código ainda presente) | `webhook-stripe`, cancelamento |
| Sentry | Erros (scrubbing LGPD) | `sentry.*.config.ts` |
| PostHog | Analytics após consentimento | `lib/analytics/client.ts` |
| Meta (WhatsApp Cloud API) | Mensagens se o escritório conectar | `lib/whatsapp/*` |

Não listados (não há uso no código conferido): Abacatepay (removido da política).
