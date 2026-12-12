# Configuração WhatsApp Cloud API (Meta) — Marple Z3

Feature flag: o recurso **só liga** se as quatro variáveis existirem e não estiverem vazias.

## Variáveis de ambiente

```bash
WHATSAPP_TOKEN=
WHATSAPP_PHONE_ID=
WHATSAPP_VERIFY_TOKEN=
WHATSAPP_APP_SECRET=
```

Opcional: `WHATSAPP_USD_BRL=5.5` (câmbio para custo estimado).

Sem essas envs: webhook retorna 503, envio retorna `desligado`, UI faz fallback para `wa.me` quando aplicável.

## Checklist Meta

1. **Conta WhatsApp Business** no Meta Business Suite / WhatsApp Manager.
2. **Número** de telefone conectado à Cloud API; anote o **Phone Number ID** → `WHATSAPP_PHONE_ID`.
3. **Token permanente** (System User) com permissão `whatsapp_business_messaging` → `WHATSAPP_TOKEN`.
4. **App Secret** do app no Meta Developers → `WHATSAPP_APP_SECRET` (HMAC do webhook).
5. **Verify token** (string secreta sua) → `WHATSAPP_VERIFY_TOKEN`.
6. **Templates** — criar e aprovar os 4 textos em `docs/whatsapp-templates.md` (nomes `marple_*`, idioma `pt_BR`).
7. **Webhook**
   - URL: `https://SEU_DOMINIO/api/whatsapp/webhook`
   - Verificar com GET (`hub.mode`, `hub.verify_token`, `hub.challenge`)
   - Assinar campo **`messages`**
   - Eventos: status (sent/delivered/read/failed) + mensagens inbound
8. Aplicar SQL: `supabase/migrations/_COPIAR_NO_SUPABASE_20261227_Z3_whatsapp.sql` no SQL Editor.

## Limites de conversas

Padrão por plano (`lib/planos/limites.ts` → `whatsappConversasMes`):

| Plano | Conversas/mês |
|---|---|
| Trial | 20 |
| Autônomo | 50 |
| Pequeno | 150 |
| Médio | 400 |
| Enterprise | 2000 |

Override por escritório: coluna `offices.whatsapp_limite_mensal`.

Aviso interno ~80% e bloqueio no limite (`whatsapp_limite` notification).

## Opt-in / opt-out (LGPD)

- Cadastro do cliente (checkbox)
- Aceite formal `/aceite/[token]` (checkbox)
- Ficha do cliente (`WhatsAppConsentimento`)
- Opt-out: `/whatsapp/parar?t=...` ou resposta `PARAR` no WhatsApp

Histórico em `whatsapp_consentimentos`; snapshot em `clients.whatsapp_opt_in_em` / `whatsapp_opt_out_em`.
