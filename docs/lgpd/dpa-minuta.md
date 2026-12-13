# Acordo de Tratamento de Dados (DPA) — minuta

**Minuta — validar com advogado antes de cobrar clientes.**

Versão alinhada aos Termos (`TERMOS_VERSAO_ATUAL`). Aceite no cadastro reutiliza `lawyers.termos_versao`, `termos_aceito_em`, `termos_aceito_ip`. Reaceite quando a versão muda.

## Partes

- **Controlador:** o escritório / advogado usuário.
- **Operador:** Marple (Prev Labs), na medida em que trata dados de clientes do controlador para prestar o SaaS.

## Objeto

Tratamento de dados pessoais de clientes do escritório, inclusive **dados de saúde** quando o controlador os inserir (laudos, perícias, CNIS, CIDs), para: cadastro, documentos, chat com IA, portal, armazenamento e comunicações essenciais.

## Instruções

O operador trata somente conforme os Termos, a Política e as ações do controlador na plataforma (incluir, corrigir, exportar, apagar, configurar retenção).

## Suboperadores

Lista em `suboperadores.md`. Inclusão relevante exige nova versão dos Termos e reaceite.

## Segurança

Controle de acesso por escritório, URLs assinadas temporárias para arquivos de cliente, log de acesso a documento sensível, sanitização da memória da IA.

## Direitos do titular

Pedidos do titular final devem ir primeiro ao controlador. Canal Marple: privacidade@marple.com.br (encarregado — confirmar se a caixa existe).

## Incidentes

Ver `incidentes.md`.

## Devolução e exclusão

Exclusão pelo controlador na ficha; retenção configurável; após exclusão, cópias em backup do Supabase Pro saem no ciclo de ~7 dias (`docs/backup.md`).
