export type SituacaoLgpd = 'ok' | 'parcial' | 'falta'

export type ItemAuditoriaLgpd = {
  id: string
  item: string
  situacao: SituacaoLgpd
  onde: string
  corrigir: string
}

/** Status operacional (código). Textos jurídicos continuam minuta. */
export const AUDITORIA_LGPD_ITENS: ItemAuditoriaLgpd[] = [
  {
    id: '1',
    item: 'Termos de uso e Política de Privacidade',
    situacao: 'ok',
    onde: 'app/(auth)/termos/page.tsx, app/(auth)/privacidade/page.tsx, lib/lgpd/constantes.ts',
    corrigir:
      'Conteúdo marcado como minuta. Advogado deve validar bases legais, transferência internacional e trechos TODO-VALIDAR (termos dos fornecedores).',
  },
  {
    id: '2',
    item: 'Lista de suboperadores publicada',
    situacao: 'ok',
    onde: 'docs/lgpd/suboperadores.md, /privacidade seção suboperadores',
    corrigir:
      'Kauã: contratos/DPA com cada fornecedor listado. Não publicar fornecedor que o código não usa.',
  },
  {
    id: '3',
    item: 'Papéis controlador/operador e DPA no cadastro',
    situacao: 'ok',
    onde: 'app/(auth)/registro/page.tsx, /termos#dpa, docs/lgpd/dpa-minuta.md, lawyers.termos_versao',
    corrigir: 'Minuta de DPA: validar com advogado. Versão gravada junto com o aceite dos Termos.',
  },
  {
    id: '4',
    item: 'Aceite de termos e reaceite por versão',
    situacao: 'ok',
    onde: 'lib/lgpd/termos.ts, components/lgpd/ReaceiteTermosModal.tsx, /api/lgpd/aceite-termos',
    corrigir: 'Nada técnico pendente. Confirmar se o IP via proxy está correto em produção.',
  },
  {
    id: '5',
    item: 'Retenção de anexos, aviso e exclusão definitiva',
    situacao: 'ok',
    onde: 'offices.retencao_anexos_meses, lgpd_retencao_avisos, lib/lgpd/retencao.ts, /api/cron/retencao-lgpd',
    corrigir: 'Garantir o cron agendado no provedor (Vercel Cron).',
  },
  {
    id: '6',
    item: 'Direitos do titular (apagar, exportar, corrigir, canal)',
    situacao: 'ok',
    onde: 'lib/lgpd/exclusao.ts, /api/lgpd/exportar-cliente, ficha do cliente, privacidade@marple.com.br',
    corrigir:
      'E-mail do encarregado precisa existir de fato (Kauã). Correção = edição da ficha pelo escritório.',
  },
  {
    id: '7',
    item: 'Acesso mínimo e log de documento sensível',
    situacao: 'ok',
    onde: 'lgpd_acesso_documentos_log, lib/lgpd/acesso.ts, /api/lgpd/acessos (acao visualizacao|download)',
    corrigir: 'Aplicar migration 20270109_LGPD2.sql para persistir a coluna acao.',
  },
  {
    id: '8',
    item: 'Arquivos: URL assinada; buckets privados',
    situacao: 'ok',
    onde: 'lib/anexos/upload.ts, lib/armazenamento/uso.ts, lib/selfie/upload.ts, portal arquivo',
    corrigir:
      'Logos institucionais podem ser públicas (não são documento de cliente). Selfie/anexos/portal usam URL assinada.',
  },
  {
    id: '9',
    item: 'Memória da IA sem dado pessoal de cliente',
    situacao: 'ok',
    onde: 'lib/ia/memoria.ts (sanitizarConteudoMemoria), e2e/lgpd-aviso-ia.spec.ts',
    corrigir: 'Heurística; revisar se novos campos de formulário entram na memória.',
  },
  {
    id: '10',
    item: 'Logs e monitoramento sem dados pessoais',
    situacao: 'ok',
    onde: 'lib/monitoring/sentry-scrub.ts, lib/analytics/client.ts (mask + consentimento)',
    corrigir: 'Conferir no painel Sentry/PostHog de tempos em tempos se algo escapou do filtro.',
  },
  {
    id: '11',
    item: 'IA: envio só via API; sem treino pelo Marple; aviso; prefs',
    situacao: 'parcial',
    onde: 'app/api/ia-consultora, lib/ia/memoria.ts (ia_aprender default true, compartilhar default false)',
    corrigir:
      'TODO-VALIDAR política de treino da Anthropic nos termos do fornecedor. Marple não treina modelos próprios.',
  },
  {
    id: '12',
    item: 'Portal do cliente: aceite LGPD, expiração e revogação',
    situacao: 'ok',
    onde: 'portal_cliente_links, app/api/portal/[token]/lgpd, revogar',
    corrigir: 'Nada técnico pendente.',
  },
  {
    id: '13',
    item: 'Cookies: banner com recusar não essencial; analytics após consentimento',
    situacao: 'ok',
    onde: 'components/lgpd/CookieBanner.tsx, lib/cookies/consent.ts, PostHogProvider',
    corrigir: 'Sentry (erros) permanece como essencial. PostHog só após aceite de analytics.',
  },
  {
    id: '14',
    item: 'Incidentes: procedimento e registro',
    situacao: 'parcial',
    onde: 'docs/lgpd/incidentes.md, docs/lgpd/incidentes-registro.md',
    corrigir:
      'Procedimento é minuta. Não há sistema de tickets de incidente no app — registro em arquivo até o advogado definir o fluxo.',
  },
  {
    id: '15',
    item: 'Backup e exclusão no ciclo de backup',
    situacao: 'ok',
    onde: 'docs/backup.md (Supabase Pro: 7 dias de pontos de restauração)',
    corrigir:
      'Dado apagado pode reaparecer se restaurar backup dos últimos 7 dias. Documentado; Kauã confirma no painel Supabase.',
  },
]
