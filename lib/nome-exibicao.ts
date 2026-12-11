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
  /** Coluna legada `lawyers.nome` quando existir. */
  nome?: string | null
  name?: string | null
  email?: string | null
  office_name?: string | null
}

/** Nome civil no cadastro (`nome` ou `name`). */
export function nomeCadastroLawyer(input: NomeExibicaoInput): string {
  return limpar(input.nome) || limpar(input.name)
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
  // Evita exibir handles crus (ex.: "Kauavieiraalves15") como nome da pessoa.
  if (/\d/.test(local) || (!/[._-]/.test(local) && local.length > 14)) {
    return ''
  }
  const formatado = local
    .replace(/[._-]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(' ')
  // Precisa parecer nome (ao menos 2 tokens ou token curto sem dígitos).
  if (!formatado || (formatado.split(' ').length < 2 && formatado.length > 12)) {
    return ''
  }
  return formatado
}

export function nomeExibicao(input: NomeExibicaoInput): string {
  const office = limpar(input.office_name)
  const display = limpar(input.display_name)
  // Nunca usar nome do escritório como nome da pessoa (nem via display_name).
  if (display && !pareceNomeEscritorio(display, office)) return display

  const name = nomeCadastroLawyer(input)
  if (name && !pareceNomeEscritorio(name, office)) return name

  const fromEmail = nomeDoEmail(limpar(input.email))
  if (fromEmail) return fromEmail

  return 'Membro'
}

/**
 * Saudação do dashboard: primeiro nome do advogado + Dr./Dra. se houver sexo/tratamento.
 * Prioridade do nome: lawyers.nome → lawyers.name → profiles.nome → user_metadata.full_name.
 * Sem nome pessoal → "Olá". Nunca usa o nome do escritório.
 */
function saudacaoSemEmoji(texto: string): string {
  return texto.replace(/\p{Extended_Pictographic}/gu, '').trim()
}

export type SaudacaoInput = NomeExibicaoInput & {
  sexo?: string | null
  tratamento?: string | null
  /** auth.user_metadata.full_name / name */
  full_name?: string | null
  /** profiles.nome quando existir */
  profile_nome?: string | null
}

/** Resolve o melhor nome pessoal disponível para saudação. */
export function nomeParaSaudacao(input: SaudacaoInput): string {
  const office = limpar(input.office_name)
  const candidatos = [
    limpar(input.nome),
    limpar(input.name),
    limpar(input.profile_nome),
    limpar(input.full_name),
    limpar(input.display_name),
  ]
  for (const c of candidatos) {
    if (c && !pareceNomeEscritorio(c, office)) return c
  }
  const fromEmail = nomeDoEmail(limpar(input.email))
  if (fromEmail) return fromEmail
  return ''
}

function prefixoTratamento(input: SaudacaoInput): 'Dr.' | 'Dra.' | '' {
  const tratamento = String(input.tratamento || '')
    .trim()
    .toLowerCase()
  if (
    tratamento === 'dra' ||
    tratamento === 'dra.' ||
    tratamento === 'doutora'
  ) {
    return 'Dra.'
  }
  if (
    tratamento === 'dr' ||
    tratamento === 'dr.' ||
    tratamento === 'doutor'
  ) {
    return 'Dr.'
  }
  const sexo = String(input.sexo || '')
    .trim()
    .toLowerCase()
  if (
    sexo === 'feminino' ||
    sexo === 'f' ||
    sexo === 'female' ||
    sexo === 'mulher'
  ) {
    return 'Dra.'
  }
  if (
    sexo === 'masculino' ||
    sexo === 'm' ||
    sexo === 'male' ||
    sexo === 'homem'
  ) {
    return 'Dr.'
  }
  return ''
}

export function saudacaoAdvogado(input: SaudacaoInput): string {
  const nome = nomeParaSaudacao(input)
  if (!nome) return 'Olá'
  const primeiro = nome.split(/\s+/).filter(Boolean)[0]
  if (!primeiro) return 'Olá'
  const prefixo = prefixoTratamento(input)
  if (prefixo) return saudacaoSemEmoji(`Olá, ${prefixo} ${primeiro}`)
  return saudacaoSemEmoji(`Olá, ${primeiro}`)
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
