/**
 * Atalhos com `/` no chat IA (Prompt Z5).
 */

export type ChatAtalhoId =
  | 'peticao'
  | 'contrato'
  | 'cliente'
  | 'prazo'
  | 'tarefa'
  | 'analise'

export type ChatAtalho = {
  id: ChatAtalhoId
  comando: `/${ChatAtalhoId}`
  rotulo: string
  descricao: string
  /** Navegação direta quando o fluxo vive em outra página. */
  href?: string
  /** Texto enviado ao chat para acionar fluxo local (ex.: petição). */
  promptChat?: string
}

export const CHAT_ATALHOS: readonly ChatAtalho[] = [
  {
    id: 'peticao',
    comando: '/peticao',
    rotulo: 'Petição',
    descricao: 'Abre o fluxo de gerar petição no chat',
    promptChat: 'Gerar petição',
  },
  {
    id: 'contrato',
    comando: '/contrato',
    rotulo: 'Contrato',
    descricao: 'Contrato de honorários',
    href: '/contratos',
    promptChat: 'Gerar contrato de honorários',
  },
  {
    id: 'cliente',
    comando: '/cliente',
    rotulo: 'Cliente',
    descricao: 'Cadastrar ou buscar cliente',
    href: '/clientes',
    promptChat: 'Quero cadastrar um cliente',
  },
  {
    id: 'prazo',
    comando: '/prazo',
    rotulo: 'Prazo',
    descricao: 'Abrir prazos processuais',
    href: '/prazos',
    promptChat: 'Quero registrar um prazo',
  },
  {
    id: 'tarefa',
    comando: '/tarefa',
    rotulo: 'Tarefa',
    descricao: 'Criar tarefa judicial/administrativa',
    href: '/tarefas',
    promptChat: 'Criar tarefa',
  },
  {
    id: 'analise',
    comando: '/analise',
    rotulo: 'Análise',
    descricao: 'Análise previdenciária do caso',
    href: '/analise-previdenciaria',
  },
] as const

/** Extrai o prefixo após `/` no final do input (ex.: "/pet" → "pet"). */
export function prefixoSlashAtalho(input: string): string | null {
  const m = /(^|\s)\/([a-zA-Z]*)$/.exec(input)
  if (!m) return null
  return m[2].toLowerCase()
}

export function filtrarAtalhos(prefixo: string): ChatAtalho[] {
  const p = prefixo.toLowerCase()
  if (!p) return [...CHAT_ATALHOS]
  return CHAT_ATALHOS.filter(
    (a) =>
      a.id.startsWith(p) ||
      a.rotulo.toLowerCase().startsWith(p) ||
      a.comando.slice(1).startsWith(p),
  )
}

/** Se a mensagem inteira for exatamente um atalho. */
export function resolverAtalhoExato(msg: string): ChatAtalho | null {
  const t = msg.trim().toLowerCase()
  return CHAT_ATALHOS.find((a) => a.comando === t) || null
}
