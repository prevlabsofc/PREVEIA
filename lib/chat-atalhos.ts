/**
 * Atalhos com `/` e chips da tela vazia do chat IA.
 * Só metadados de UI — a execução continua em enviar()/resolverAtalhoExato.
 */

export type ChatAtalhoGrupo =
  | 'peticoes'
  | 'clientes'
  | 'contratos'
  | 'analise'
  | 'prazos'
  | 'duvidas'
  | 'ajuda'

export type ChatAtalhoIcone =
  | 'file-pen'
  | 'file-search'
  | 'copy'
  | 'user-plus'
  | 'search'
  | 'link'
  | 'scroll'
  | 'stamp'
  | 'scale'
  | 'file-spreadsheet'
  | 'calendar-clock'
  | 'list-todo'
  | 'help-circle'
  | 'users'
  | 'gauge'
  | 'message-circle'

export type ChatAtalho = {
  id: string
  comando: `/${string}`
  rotulo: string
  descricao: string
  grupo: ChatAtalhoGrupo
  icone: ChatAtalhoIcone
  /** Destaca nos 8 chips da tela vazia. */
  destaque?: boolean
  /** Navegação direta quando o fluxo vive em outra página. */
  href?: string
  /** Texto enviado ao chat para acionar fluxo. */
  promptChat?: string
  /** Preenche o campo (não envia) — ex.: "Gere uma petição de …". */
  preencher?: string
}

export const CHAT_ATALHO_GRUPOS: readonly {
  id: ChatAtalhoGrupo
  rotulo: string
}[] = [
  { id: 'peticoes', rotulo: 'Petições' },
  { id: 'clientes', rotulo: 'Clientes' },
  { id: 'contratos', rotulo: 'Contratos' },
  { id: 'analise', rotulo: 'Análise' },
  { id: 'prazos', rotulo: 'Prazos e tarefas' },
  { id: 'duvidas', rotulo: 'Dúvidas' },
  { id: 'ajuda', rotulo: 'Ajuda' },
] as const

export const CHAT_ATALHOS: readonly ChatAtalho[] = [
  // Petições
  {
    id: 'peticao',
    comando: '/peticao',
    rotulo: 'Gerar petição',
    descricao: 'Abre o fluxo de gerar petição no chat',
    grupo: 'peticoes',
    icone: 'file-pen',
    destaque: true,
    promptChat: 'Gerar petição',
    preencher: 'Gere uma petição de ',
  },
  {
    id: 'analisar_peticao',
    comando: '/analisar-peticao',
    rotulo: 'Analisar e corrigir uma petição',
    descricao: 'Avalie e corrija uma peça anexada',
    grupo: 'peticoes',
    icone: 'file-search',
    destaque: true,
    promptChat: 'Analisar e corrigir uma petição',
    preencher: 'Analise e corrija a petição anexada: ',
  },
  {
    id: 'clonar_peticao',
    comando: '/clonar-peticao',
    rotulo: 'Clonar petição em modelo',
    descricao: 'Transforma uma peça em modelo pessoal',
    grupo: 'peticoes',
    icone: 'copy',
    promptChat: 'Clonar petição em modelo',
    preencher: 'Quero clonar esta petição em um modelo pessoal',
  },
  // Clientes
  {
    id: 'cliente',
    comando: '/cliente',
    rotulo: 'Cadastrar cliente',
    descricao: 'Cadastrar ou buscar cliente',
    grupo: 'clientes',
    icone: 'user-plus',
    destaque: true,
    href: '/clientes',
    promptChat: 'Quero cadastrar um cliente',
  },
  {
    id: 'buscar_peticoes_cliente',
    comando: '/buscar-peticoes',
    rotulo: 'Buscar petições de um cliente',
    descricao: 'Localiza peças pelo nome do cliente',
    grupo: 'clientes',
    icone: 'search',
    promptChat: 'Busque as petições do cliente ',
    preencher: 'Busque as petições do cliente ',
  },
  {
    id: 'portal_cliente',
    comando: '/portal-cliente',
    rotulo: 'Enviar link do portal ao cliente',
    descricao: 'Gera e envia o link do portal',
    grupo: 'clientes',
    icone: 'link',
    promptChat: 'Enviar link do portal ao cliente',
    preencher: 'Envie o link do portal para o cliente ',
  },
  // Contratos
  {
    id: 'contrato',
    comando: '/contrato',
    rotulo: 'Contrato de honorários',
    descricao: 'Contrato de honorários',
    grupo: 'contratos',
    icone: 'scroll',
    destaque: true,
    href: '/contratos',
    promptChat: 'Gerar contrato de honorários',
  },
  {
    id: 'procuracao',
    comando: '/procuracao',
    rotulo: 'Procuração',
    descricao: 'Gerar procuração',
    grupo: 'contratos',
    icone: 'stamp',
    promptChat: 'Gerar procuração',
    preencher: 'Gere uma procuração para ',
  },
  // Análise
  {
    id: 'analise',
    comando: '/analise',
    rotulo: 'Análise previdenciária',
    descricao: 'Análise previdenciária do caso',
    grupo: 'analise',
    icone: 'scale',
    destaque: true,
    href: '/analise-previdenciaria',
  },
  {
    id: 'ler_cnis',
    comando: '/cnis',
    rotulo: 'Ler um CNIS',
    descricao: 'Extrai dados de um CNIS anexado',
    grupo: 'analise',
    icone: 'file-spreadsheet',
    promptChat: 'Ler um CNIS',
    preencher: 'Leia o CNIS anexado e resuma os vínculos',
  },
  // Prazos e tarefas
  {
    id: 'prazo',
    comando: '/prazo',
    rotulo: 'Criar prazo a partir de intimação',
    descricao: 'Registrar prazo processual',
    grupo: 'prazos',
    icone: 'calendar-clock',
    destaque: true,
    href: '/prazos',
    promptChat: 'Criar prazo a partir de intimação',
  },
  {
    id: 'tarefa',
    comando: '/tarefa',
    rotulo: 'Criar tarefa',
    descricao: 'Criar tarefa judicial/administrativa',
    grupo: 'prazos',
    icone: 'list-todo',
    destaque: true,
    href: '/tarefas',
    promptChat: 'Criar tarefa',
  },
  // Dúvidas
  {
    id: 'duvida_bpc',
    comando: '/bpc',
    rotulo: 'Carência do BPC/LOAS',
    descricao: 'Requisitos e carência do BPC',
    grupo: 'duvidas',
    icone: 'help-circle',
    destaque: true,
    promptChat: 'Qual a carência do BPC/LOAS?',
  },
  {
    id: 'duvida_rural',
    comando: '/rural',
    rotulo: 'Como provar atividade rural',
    descricao: 'Provas de atividade rural',
    grupo: 'duvidas',
    icone: 'help-circle',
    promptChat: 'Como provar atividade rural?',
  },
  {
    id: 'duvida_docs_rural',
    comando: '/docs-rural',
    rotulo: 'Documentos para aposentadoria rural',
    descricao: 'Lista de documentos',
    grupo: 'duvidas',
    icone: 'help-circle',
    promptChat: 'Documentos para aposentadoria rural?',
  },
  {
    id: 'duvida_sm',
    comando: '/salario-maternidade',
    rotulo: 'Valor do salário-maternidade no ano',
    descricao: 'Valores atualizados',
    grupo: 'duvidas',
    icone: 'help-circle',
    promptChat: 'Valor do salário-maternidade no ano?',
  },
  {
    id: 'duvida_auxilio',
    comando: '/auxilio-incapacidade',
    rotulo: 'Requisitos do auxílio por incapacidade',
    descricao: 'Requisitos do benefício',
    grupo: 'duvidas',
    icone: 'help-circle',
    promptChat: 'Requisitos para auxílio por incapacidade?',
  },
  // Ajuda
  {
    id: 'convidar_equipe',
    comando: '/convidar-equipe',
    rotulo: 'Como convidar minha equipe',
    descricao: 'Guia para convites',
    grupo: 'ajuda',
    icone: 'users',
    promptChat: 'Como convidar minha equipe?',
  },
  {
    id: 'consumo_plano',
    comando: '/consumo',
    rotulo: 'Ver meu consumo do plano',
    descricao: 'Uso e limites do plano',
    grupo: 'ajuda',
    icone: 'gauge',
    href: '/assinatura',
    promptChat: 'Ver meu consumo do plano',
  },
] as const

/** Os 8 chips da tela vazia (ordem de destaque). */
export function atalhosDestaque(): ChatAtalho[] {
  const marked = CHAT_ATALHOS.filter((a) => a.destaque)
  if (marked.length >= 8) return marked.slice(0, 8)
  const rest = CHAT_ATALHOS.filter((a) => !a.destaque)
  return [...marked, ...rest].slice(0, 8)
}

export function atalhosPorGrupo(): { grupo: ChatAtalhoGrupo; rotulo: string; itens: ChatAtalho[] }[] {
  return CHAT_ATALHO_GRUPOS.map((g) => ({
    grupo: g.id,
    rotulo: g.rotulo,
    itens: CHAT_ATALHOS.filter((a) => a.grupo === g.id),
  })).filter((g) => g.itens.length > 0)
}

/** Extrai o prefixo após `/` no final do input (ex.: "/pet" → "pet"). */
export function prefixoSlashAtalho(input: string): string | null {
  const m = /(^|\s)\/([a-zA-Z0-9\-]*)$/.exec(input)
  if (!m) return null
  return m[2].toLowerCase()
}

export function filtrarAtalhos(prefixo: string): ChatAtalho[] {
  const p = prefixo.toLowerCase()
  if (!p) return [...CHAT_ATALHOS]
  return CHAT_ATALHOS.filter(
    (a) =>
      a.id.toLowerCase().startsWith(p) ||
      a.rotulo.toLowerCase().includes(p) ||
      a.comando.slice(1).toLowerCase().startsWith(p) ||
      a.comando.slice(1).toLowerCase().includes(p),
  )
}

/** Se a mensagem inteira for exatamente um atalho. */
export function resolverAtalhoExato(msg: string): ChatAtalho | null {
  const t = msg.trim().toLowerCase()
  return CHAT_ATALHOS.find((a) => a.comando === t) || null
}
