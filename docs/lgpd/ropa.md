# Registro das operações de tratamento (RoPA) — minuta

**Minuta — validar com advogado antes de cobrar clientes.** Categorias conferidas no schema e no código; não é parecer jurídico.

| # | Operação | Titulares | Dados | Finalidade | Base (minuta) | Controlador / operador | Retenção | Destinatários |
|---|----------|-----------|-------|------------|---------------|------------------------|----------|---------------|
| 1 | Conta do advogado | Advogado usuário | nome, e-mail, CPF, OAB, telefone, endereço profissional | Conta, faturamento, suporte | Contrato | Marple controlador destes dados | Conta ativa + prazos legais (minuta) | Supabase, pagamentos, e-mail |
| 2 | Cadastro de clientes do escritório | Clientes do escritório | identificação, contato, processo, notas | Gestão do caso | Instrução do controlador | Escritório controlador; Marple operador | Caso ativo + `retencao_anexos_meses` após arquivo | Supabase |
| 3 | Documentos e anexos (saúde) | Clientes | laudos, perícias, CNIS, petições | Geração/armazenamento de peças | Instrução do controlador | idem | idem; exclusão manual ou cron | Storage privado, URLs assinadas |
| 4 | IA (chat e petições) | Clientes / advogado | trechos enviados na API | Gerar resposta/peça | Instrução + contrato | Marple operador quanto a dados de cliente | Sem treino pelo Marple; memória sanitizada | Anthropic (TODO-VALIDAR treino/local) |
| 5 | Portal do cliente | Cliente final | selfie/docs via link | Envio de documentos | Aceite LGPD no link | Controlador: escritório | Link expira / revoga | Storage privado |
| 6 | Pagamentos | Advogado | dados de cobrança via PSP | Assinatura | Contrato | Marple + PSP | Política do PSP | Asaas, InfinitePay, Stripe |
| 7 | WhatsApp | Cliente (opt-in) | telefone, templates | Comunicação do escritório | Consentimento no produto | Escritório controlador | Opt-out | Meta |
| 8 | Logs de segurança | Advogado | IP no aceite; log de doc sensível | Auditoria | Obrigação / segurança (minuta) | Marple operador/controlador conforme o dado | Logs de acesso no banco | — |
| 9 | Analytics/erros | Advogado (id) | eventos mascarados; erros scrubados | Melhoria e estabilidade | Consentimento (PostHog); essencial (Sentry — minuta) | Marple | Política do fornecedor | PostHog, Sentry |
