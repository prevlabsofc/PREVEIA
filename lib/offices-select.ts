/**
 * Select canônico de `offices` — só colunas confirmadas em produção.
 * NÃO incluir: descricao_curta, tipo_atuacao, onboarding_escritorio_concluido
 * (podem ainda não existir em todas as bases).
 */

export const OFFICES_SELECT_SAFE = [
  'id',
  'nome',
  'cnpj',
  'oab_sociedade',
  'logo_url',
  'cep',
  'logradouro',
  'numero',
  'complemento',
  'bairro',
  'cidade',
  'uf',
  'email_intimacao',
  'email_comercial',
  'telefone',
  'created_at',
  'owner_id',
  'team_name',
  'parent_office_id',
  'is_active',
].join(', ')
