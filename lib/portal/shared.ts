/** Helpers e tipos compartilhados do Portal do Cliente (seguros para client). */

export const PORTAL_VALIDADE_DIAS = 30

export const PORTAL_LGPD_VERSAO = '2026-12-12'

export const PORTAL_LGPD_TEXTO_CURTO =
  'Este escritório é o controlador dos seus dados pessoais (LGPD). ' +
  'Usamos seus documentos e dados apenas para acompanhar e instruir o seu caso previdenciário. ' +
  'Você pode pedir acesso, correção ou exclusão pelos canais do escritório. ' +
  'Ao continuar, você confirma que leu e aceita este termo.'

export type StatusPortalLink = 'ativo' | 'revogado' | 'expirado'

export type StatusChecklistItem = 'pendente' | 'enviado' | 'aprovado'

export type StatusEtapa = 'pendente' | 'atual' | 'concluida'

export type PortalIdentityMethod = 'cpf4' | 'birth_date'

export type SnapshotPortal = {
  cliente_id: string
  nome: string | null
  cpf_mascarado: string | null
  tem_cpf: boolean
  tem_nascimento: boolean
  email: string | null
  telefone: string | null
  escritorio_nome: string | null
  escritorio_logo_url: string | null
  advogado_nome: string | null
  gerado_em: string
}

/** Etapas padrão do andamento (escritório pode alterar status). */
export const PORTAL_ETAPAS_PADRAO: ReadonlyArray<{
  chave: string
  titulo: string
  ordem: number
}> = [
  { chave: 'documentos', titulo: 'Documentos', ordem: 1 },
  { chave: 'pedido_inss', titulo: 'Pedido no INSS', ordem: 2 },
  { chave: 'analise', titulo: 'Análise', ordem: 3 },
  { chave: 'decisao', titulo: 'Decisão', ordem: 4 },
  { chave: 'acao_judicial', titulo: 'Ação judicial', ordem: 5 },
]

/** Checklist genérica quando o tipo de benefício não é conhecido. */
export const PORTAL_CHECKLIST_PADRAO: readonly string[] = [
  'RG e CPF',
  'Comprovante de residência',
  'Carteira de trabalho (se houver)',
  'Extrato CNIS',
  'Documentos do benefício / carta do INSS (se houver)',
]

export function urlPublicaPortal(token: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '')
  return `${base}/portal/${token}`
}

export function telefoneParaWaMe(telefone: string | null | undefined): string | null {
  if (!telefone) return null
  const digits = telefone.replace(/\D/g, '')
  if (digits.length < 10) return null
  return digits.startsWith('55') ? digits : `55${digits}`
}
