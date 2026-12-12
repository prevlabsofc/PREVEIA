import 'server-only'

/**
 * Tutorial / guias pelo chat — reexporta defs e resolve tópicos.
 */

import {
  CHAT_GUIAS,
  isGuiaChatId,
  type GuiaChatDef,
  type GuiaChatId,
} from '@/lib/tutorial'

export type { GuiaChatId, GuiaChatDef }
export { CHAT_GUIAS, isGuiaChatId }

/** Alias de frases comuns → id do guia. */
const ALIASES: Record<string, GuiaChatId> = {
  convidar: 'convidar_equipe',
  convite: 'convidar_equipe',
  equipe: 'convidar_equipe',
  'convidar equipe': 'convidar_equipe',
  peticao: 'gerar_peticao',
  petição: 'gerar_peticao',
  'gerar peticao': 'gerar_peticao',
  'gerar petição': 'gerar_peticao',
  cliente: 'cadastrar_cliente',
  'cadastrar cliente': 'cadastrar_cliente',
  tarefa: 'criar_tarefa',
  'criar tarefa': 'criar_tarefa',
  consumo: 'ver_consumo',
  plano: 'ver_consumo',
  'meu plano': 'ver_consumo',
  assinatura: 'ver_consumo',
  logo: 'colocar_logo',
  'colocar logo': 'colocar_logo',
  'colocar a logo': 'colocar_logo',
  armazenamento: 'armazenamento',
  espaco: 'armazenamento',
  espaço: 'armazenamento',
}

export function resolverGuiaId(raw: string | null | undefined): GuiaChatId | null {
  const t = String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
  if (!t) return null
  if (isGuiaChatId(t)) return t
  const semAcento = t
  if (ALIASES[semAcento]) return ALIASES[semAcento]
  // tópico sem acento vs chave
  for (const [k, id] of Object.entries(ALIASES)) {
    const kNorm = k
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
    if (semAcento.includes(kNorm) || kNorm.includes(semAcento)) return id
  }
  for (const id of Object.keys(CHAT_GUIAS) as GuiaChatId[]) {
    const titulo = CHAT_GUIAS[id].titulo
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
    if (titulo.includes(semAcento) || semAcento.includes(titulo)) return id
  }
  return null
}

export function montarRespostaGuia(guia: GuiaChatDef): {
  mensagem: string
  dados: Record<string, unknown>
} {
  const passos = guia.passosChat.map((p, i) => `${i + 1}. ${p}`).join('\n')
  return {
    mensagem: `**${guia.titulo}**\n${passos}\n\nToque em “Mostrar na tela” para eu destacar o caminho com a seta.`,
    dados: {
      ui: 'mostrar_guia',
      guiaId: guia.id,
      titulo: guia.titulo,
      passos: guia.passosChat,
      ctaLabel: 'Mostrar na tela',
    },
  }
}
