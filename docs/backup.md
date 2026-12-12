# Backup e exportação de dados (Prompt V)

## Backup diário do Supabase (plano Pro)

O projeto Marple usa **Supabase Pro**, que inclui:

| Item | Detalhe |
|------|---------|
| Backup automático | Diário (gerenciado pela plataforma) |
| Retenção | **7 dias** de pontos de restauração |
| Escopo | Banco Postgres completo (schema + dados) + metadados do projeto |
| Storage de objetos | Incluído no snapshot do projeto conforme a política atual do Supabase Pro |

Consulte o painel: **Project Settings → Database → Backups** (ou a documentação oficial do plano Pro vigente).

### Como restaurar

1. Abra o projeto no [Supabase Dashboard](https://supabase.com/dashboard).
2. Vá em **Database → Backups** (ou **Settings → Database**).
3. Escolha um ponto de restauração dentro da janela de **7 dias**.
4. Confirme a restauração (isso **substitui** o estado atual do banco pelo snapshot escolhido).
5. Após restaurar, valide RLS, Storage e variáveis de ambiente; se necessário, reaplique migrations pendentes listadas em `supabase/migrations/_COPIAR_NO_SUPABASE_*.sql`.

> Restauração de backup é operação de **infraestrutura** (dono do projeto / ops). Não é o mesmo que “Exportar tudo” na interface do advogado.

---

## “Exportar tudo” (produto)

Disponível em **Ajustes → Privacidade e dados → Exportar tudo**.

Gera em segundo plano um `.zip` com:

- Petições e contratos (`.docx`)
- Modelos do escritório (`.docx`)
- Clientes (`.xlsx` e `.csv`)
- Anexos registrados

Quando pronto: **notificação no app + e-mail** com **link assinado** que **expira em 7 dias**. A solicitação fica registrada (quem pediu e quando) em `exportacao_solicitacoes`.

Escopo:

- **Dono** do escritório → dados do escritório
- **Membro** → apenas o que a permissão permite (próprios documentos/clientes, etc.)

Migration: `20261223_V_exportacao.sql` / `_COPIAR_NO_SUPABASE_20261223_V_exportacao.sql`.

---

## O que cada um cobre

| | Backup Supabase Pro | Exportar tudo |
|--|---------------------|---------------|
| Quem usa | Ops / dono do projeto | Advogado / escritório |
| Formato | Snapshot do Postgres (+ política de Storage do Pro) | ZIP legível (DOCX, XLSX, CSV, anexos) |
| Retenção | 7 dias de pontos | Link do ZIP: 7 dias; arquivo no bucket até exclusão/expurgo |
| Petições, clientes, anexos | Sim (no banco/storage) | Sim (exportável) |
| Config interna (assinaturas, cotas, logs de sistema) | Sim | Não (não é o objetivo) |
| Auth (`auth.users`) | Sim (no backup do projeto) | Não |
| Recuperação de desastre | Sim (restaurar projeto) | Não — só cópia para o usuário levar embora |
| Portabilidade LGPD / saída | Parcial | Sim — pensado para o titular/escritório baixar |

### Resumo prático

- **Desastre / rollback de dados** → use o **backup diário do Supabase Pro** (7 dias).
- **Advogado quer levar petições, modelos, clientes e anexos** → use **Exportar tudo**.
- **Cancelamento / bloqueio por falta de pagamento** → dados ficam **30 dias** (`DIAS_RETENCAO_POS_CANCELAMENTO`) para exportação, com avisos D-7 e D-1; depois exclusão definitiva (cron diário LGPD). Reativar no prazo cancela a exclusão programada.
