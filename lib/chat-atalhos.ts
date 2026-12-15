/**
 * Atalhos com `/` e chips da tela vazia do chat IA.
 * Clique só preenche o composer — nunca navega para outra página.
 * A execução continua em enviar() / tools do chat-acoes.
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
  /**
   * @deprecated Não redirecionar — ações rodam no chat.
   * Mantido só para compatibilidade; IaChatApp ignora.
   */
  href?: string
  /** Texto enviado ao chat se o usuário mandar o comando exato sem preencher. */
  promptChat?: string
  /** Preenche o campo (não envia) — template com campos a completar. */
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
    descricao: 'Gera a peça no chat (texto e/ou anexos)',
    grupo: 'peticoes',
    icone: 'file-pen',
    destaque: true,
    promptChat: 'Gerar petição',
    preencher:
      'Gerar petição: benefício/tipo, nome do cliente, CPF, fatos principais, DER/NB… (pode anexar CNIS, docs ou minuta)',
  },
  {
    id: 'analisar_peticao',
    comando: '/analisar-peticao',
    rotulo: 'Analisar e corrigir uma petição',
    descricao: 'Avalia e corrige forma; sugere mérito',
    grupo: 'peticoes',
    icone: 'file-search',
    destaque: true,
    promptChat: 'Analisar e corrigir uma petição',
    preencher:
      'Analisar e corrigir a petição: (cole o texto ou anexe .docx/.pdf)',
  },
  {
    id: 'clonar_peticao',
    comando: '/clonar-peticao',
    rotulo: 'Clonar petição em modelo',
    descricao: 'Transforma uma peça em modelo pessoal',
    grupo: 'peticoes',
    icone: 'copy',
    promptChat: 'Clonar petição em modelo',
    preencher:
      'Clonar esta petição em modelo pessoal: (anexe .docx/.pdf ou indique o documento)',
  },
  // Clientes
  {
    id: 'cliente',
    comando: '/cliente',
    rotulo: 'Cadastrar cliente',
    descricao: 'Cadastra no chat a partir de texto/anexos',
    grupo: 'clientes',
    icone: 'user-plus',
    destaque: true,
    promptChat: 'Quero cadastrar um cliente',
    preencher:
      'Cadastrar cliente: nome, CPF, nascimento, telefone, e-mail, endereço, estado civil, profissão, NIT/NB… (pode anexar RG, CNH, CNIS ou comprovante)',
  },
  {
    id: 'buscar_peticoes_cliente',
    comando: '/buscar-peticoes',
    rotulo: 'Buscar petições de um cliente',
    descricao: 'Localiza peças pelo nome do cliente',
    grupo: 'clientes',
    icone: 'search',
    promptChat: 'Busque as petições do cliente ',
    preencher: 'Buscar petições do cliente: nome ou CPF…',
  },
  {
    id: 'portal_cliente',
    comando: '/portal-cliente',
    rotulo: 'Enviar link do portal ao cliente',
    descricao: 'Gera e envia o link do portal',
    grupo: 'clientes',
    icone: 'link',
    promptChat: 'Enviar link do portal ao cliente',
    preencher:
      'Enviar link do portal para o cliente: nome ou CPF… (e-mail/WhatsApp se quiser enviar)',
  },
  // Contratos
  {
    id: 'contrato',
    comando: '/contrato',
    rotulo: 'Contrato de honorários',
    descricao: 'Gera contrato (+ procuração) no chat',
    grupo: 'contratos',
    icone: 'scroll',
    destaque: true,
    promptChat: 'Gerar contrato de honorários',
    preencher:
      'Contrato de honorários: cliente (nome/CPF), percentual ou valor, forma de pagamento, objeto/benefício… (pode cadastrar o cliente junto)',
  },
  {
    id: 'procuracao',
    comando: '/procuracao',
    rotulo: 'Procuração',
    descricao: 'Gerar procuração',
    grupo: 'contratos',
    icone: 'stamp',
    promptChat: 'Gerar procuração',
    preencher:
      'Gerar procuração para: cliente (nome/CPF), poderes/objeto…',
  },
  // Análise
  {
    id: 'analise',
    comando: '/analise',
    rotulo: 'Análise previdenciária',
    descricao: 'Parecer técnico no chat',
    grupo: 'analise',
    icone: 'scale',
    destaque: true,
    promptChat: 'Fazer análise previdenciária',
    preencher:
      'Análise previdenciária: benefício pretendido, nascimento, sexo, zona (rural/urbana), atividade especial… (anexe o CNIS se tiver)',
  },
  {
    id: 'ler_cnis',
    comando: '/cnis',
    rotulo: 'Ler um CNIS',
    descricao: 'Extrai dados de um CNIS anexado',
    grupo: 'analise',
    icone: 'file-spreadsheet',
    promptChat: 'Ler um CNIS',
    preencher:
      'Ler o CNIS anexado e resumir vínculos, carência e tempo de contribuição',
  },
  // Prazos e tarefas
  {
    id: 'prazo',
    comando: '/prazo',
    rotulo: 'Criar prazo a partir de intimação',
    descricao: 'Extrai intimação e cria o prazo',
    grupo: 'prazos',
    icone: 'calendar-clock',
    destaque: true,
    promptChat: 'Criar prazo a partir de intimação',
    preencher:
      'Criar prazo a partir desta intimação: (cole o texto ou anexe a publicação) — processo, órgão, ato, data de publicação, prazo em dias…',
  },
  {
    id: 'tarefa',
    comando: '/tarefa',
    rotulo: 'Criar tarefa',
    descricao: 'Cria tarefa no chat',
    grupo: 'prazos',
    icone: 'list-todo',
    destaque: true,
    promptChat: 'Criar tarefa',
    preencher:
      'Criar tarefa: título, data/hora, responsável, prioridade, cliente/processo, o que fazer…',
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
    preencher: 'Qual a carência do BPC/LOAS e quais os requisitos?',
  },
  {
    id: 'duvida_rural',
    comando: '/rural',
    rotulo: 'Como provar atividade rural',
    descricao: 'Provas de atividade rural',
    grupo: 'duvidas',
    icone: 'help-circle',
    promptChat: 'Como provar atividade rural?',
    preencher: 'Como provar atividade rural?',
  },
  {
    id: 'duvida_docs_rural',
    comando: '/docs-rural',
    rotulo: 'Documentos para aposentadoria rural',
    descricao: 'Lista de documentos',
    grupo: 'duvidas',
    icone: 'help-circle',
    promptChat: 'Documentos para aposentadoria rural?',
    preencher: 'Quais documentos para aposentadoria rural?',
  },
  {
    id: 'duvida_sm',
    comando: '/salario-maternidade',
    rotulo: 'Valor do salário-maternidade no ano',
    descricao: 'Valores atualizados',
    grupo: 'duvidas',
    icone: 'help-circle',
    promptChat: 'Valor do salário-maternidade no ano?',
    preencher: 'Qual o valor do salário-maternidade neste ano?',
  },
  {
    id: 'duvida_auxilio',
    comando: '/auxilio-incapacidade',
    rotulo: 'Requisitos do auxílio por incapacidade',
    descricao: 'Requisitos do benefício',
    grupo: 'duvidas',
    icone: 'help-circle',
    promptChat: 'Requisitos para auxílio por incapacidade?',
    preencher: 'Quais os requisitos do auxílio por incapacidade?',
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
    preencher: 'Como convidar minha equipe no Marple?',
  },
  {
    id: 'consumo_plano',
    comando: '/consumo',
    rotulo: 'Ver meu consumo do plano',
    descricao: 'Uso e limites do plano',
    grupo: 'ajuda',
    icone: 'gauge',
    promptChat: 'Ver meu consumo do plano',
    preencher: 'Ver meu consumo do plano neste mês',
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
