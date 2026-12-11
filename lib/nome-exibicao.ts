/**
 * Nome mostrado na equipe, chat e tarefas.
 *
 * Prioridade:
 * 1. display_name do membership (editável pelo CEO)
 * 2. lawyers.name — se NÃO for o nome do escritório
 * 3. parte local do e-mail
 * 4. "Membro"
 *
 * Corrige o bug em que `lawyers.name` foi preenchido com o nome do escritório
 * (ex.: "PREV LABS") e os dois membros apareciam iguais.
 */

export type NomeExibicaoInput = {
  display_name?: string | null
  name?: string | null
  email?: string | null
  office_name?: string | null
}

function limpar(v: string | null | undefined): string {
  return String(v || '').trim()
}

function pareceNomeEscritorio(nome: string, officeName: string): boolean {
  if (!nome || !officeName) return false
  return nome.toLocaleLowerCase('pt-BR') === officeName.toLocaleLowerCase('pt-BR')
}

function nomeDoEmail(email: string): string {
  const local = email.split('@')[0]?.trim()
  if (!local) return ''
  return local
    .replace(/[._-]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ')
}

export function nomeExibicao(input: NomeExibicaoInput): string {
  const display = limpar(input.display_name)
  if (display) return display

  const name = limpar(input.name)
  const office = limpar(input.office_name)
  if (name && !pareceNomeEscritorio(name, office)) return name

  const fromEmail = nomeDoEmail(limpar(input.email))
  if (fromEmail) return fromEmail

  if (name) return name
  return 'Membro'
}

/** Iniciais para avatar a partir do nome de exibição. */
export function iniciaisNome(nome: string): string {
  return (
    nome
      .split(/\s+/)
      .map((w) => w[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?'
  )
}
