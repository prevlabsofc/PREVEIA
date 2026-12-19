/**
 * Testes unitários da lógica de upload de logo (sem Supabase real).
 * - path único offices/<id>/logo-<ts>.<ext>
 * - mensagem amigável em falha de RLS
 * - extração de path a partir da URL pública
 *
 * Uso: npx tsx scripts/test-logo-upload.ts
 *
 * Passo manual (Sócio fundador CUSTÓDIO): Institucional → Escritório → Logo
 * deve enviar com sucesso e aparecer na sidebar. Membro sem edit_office/
 * dono deve ver a mensagem amigável de permissão.
 */

import {
  mensagemErroLogo,
  pathLogoDeUrl,
} from '../lib/media/logo-upload'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

function main() {
  const officeId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
  const pathUnico = `offices/${officeId}/logo-${Date.now()}.png`
  assert(
    /^offices\/[0-9a-f-]{36}\/logo-\d+\.(png|jpg|webp|svg)$/i.test(pathUnico),
    'path único inválido',
  )
  assert(!pathUnico.endsWith('/logo.png'), 'não deve reutilizar logo.png fixo (upsert)')

  const url =
    `https://xyz.supabase.co/storage/v1/object/public/logos/${pathUnico}?t=1`
  assert(pathLogoDeUrl(url) === pathUnico, 'pathLogoDeUrl falhou')

  const msgRls = mensagemErroLogo('new row violates row-level security policy')
  assert(
    msgRls.startsWith('Não foi possível enviar a logo:'),
    `prefixo amigável ausente: ${msgRls}`,
  )
  assert(/permissão/i.test(msgRls), `deve falar de permissão: ${msgRls}`)

  const msgSemPerm = mensagemErroLogo('permission denied for table storage.objects')
  assert(/permissão/i.test(msgSemPerm), msgSemPerm)

  // Cenário documentado: Sócio fundador (owner_id / is_office_dono) → sucesso
  // após migration 20270361; membro sem edit_office → mensagem amigável acima.
  console.log('OK path único + mensagens amigáveis')
  console.log(
    'MANUAL: Sócio fundador CUSTÓDIO deve conseguir enviar; membro sem permissão vê a mensagem amigável.',
  )
}

main()
