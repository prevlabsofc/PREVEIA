import { calcularProgressoCadastro } from '@/lib/cadastro-progresso'
import { diasDesde } from '@/lib/formatar-data'
import { primeiroNomeDe } from './template'
import {
  PRIORIDADE_TIPO,
  type LembreteCandidato,
  type LawyerLembreteRow,
  type TipoLembrete,
} from './tipos'

export type EnvioPrevio = { user_id: string; tipo: string; etapa: number; enviado_em: string }

export type DocMeta = {
  lawyer_id: string
  count: number
  lastCreatedAt: string | null
}

const ETAPAS_CADASTRO = [1, 3, 7] as const
const ETAPAS_PRIMEIRA = [2, 5, 10] as const

function jaEnviado(
  prev: Set<string>,
  userId: string,
  tipo: TipoLembrete,
  etapa: number
): boolean {
  return prev.has(`${userId}|${tipo}|${etapa}`)
}

function chavePrev(userId: string, tipo: string, etapa: number): string {
  return `${userId}|${tipo}|${etapa}`
}

function enviouHoje(previos: EnvioPrevio[], userId: string, hojeIsoDay: string): boolean {
  return previos.some(
    (e) => e.user_id === userId && String(e.enviado_em).slice(0, 10) === hojeIsoDay
  )
}

/** Dia civil YYYY-MM-DD em America/Sao_Paulo. */
export function diaBrasilia(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

function candidatosParaLawyer(
  law: LawyerLembreteRow,
  docs: DocMeta | undefined,
  prevSet: Set<string>,
  agora: Date
): LembreteCandidato[] {
  const email = String(law.email || '').trim()
  if (!email || !email.includes('@')) return []
  if (law.receber_lembretes === false) return []

  const out: LembreteCandidato[] = []
  const nome = primeiroNomeDe(law.name, email)
  const diasCadastro = diasDesde(law.created_at, agora)
  if (diasCadastro === null) return []

  const progresso = calcularProgressoCadastro(law)
  const docsCount = docs?.count ?? 0
  const lastDoc = docs?.lastCreatedAt ?? null
  const diasSemDoc = lastDoc != null ? diasDesde(lastDoc, agora) : null

  // A) Cadastro incompleto — para ao completar
  if (!progresso.completo) {
    for (const etapa of ETAPAS_CADASTRO) {
      if (diasCadastro < etapa) continue
      if (jaEnviado(prevSet, law.id, 'cadastro_incompleto', etapa)) continue
      const pendente = progresso.pendentes[0]
      const lista = progresso.pendentes.map((p) => p.label)
      const assuntos: Record<number, string> = {
        1: 'Falta pouco pra sua primeira petição',
        3: 'Complete seu cadastro no Marple',
        7: 'Último lembrete: complete seu cadastro',
      }
      const paragrafos: Record<number, string[]> = {
        1: [
          'Seu perfil ainda tem alguns campos pendentes. Completar o cadastro deixa as petições prontas com seus dados e assinatura.',
        ],
        3: [
          'Só faltam poucos dados no seu perfil. Leva menos de 2 minutos e você já gera petições com a cara do seu escritório.',
        ],
        7: [
          'Este é o último lembrete sobre o cadastro. Depois disso, seguimos em silêncio — mas a porta continua aberta.',
        ],
      }
      out.push({
        userId: law.id,
        email,
        nome,
        tipo: 'cadastro_incompleto',
        etapa,
        ctaHref: pendente?.href || '/configuracoes?tab=pessoal',
        ctaLabel: pendente ? `Completar ${pendente.label}` : 'Completar cadastro',
        subject: assuntos[etapa] || 'Complete seu cadastro',
        paragrafos: paragrafos[etapa] || [],
        lista: etapa === 1 ? lista : lista.slice(0, 4),
        motivo: `Cadastro incompleto há ${diasCadastro}d (etapa ${etapa}d); faltam: ${lista.join(', ')}`,
      })
    }
  }

  // B) Nenhuma petição — para ao gerar a primeira
  if (docsCount === 0) {
    for (const etapa of ETAPAS_PRIMEIRA) {
      if (diasCadastro < etapa) continue
      if (jaEnviado(prevSet, law.id, 'primeira_peticao', etapa)) continue
      const assuntos: Record<number, string> = {
        2: 'Gere sua primeira petição em 2 minutos',
        5: 'Modelos prontos e tempo economizado no Marple',
        10: 'Podemos ajudar você a gerar a primeira petição?',
      }
      const paragrafos: Record<number, string[]> = {
        2: [
          'No Marple você gera petições previdenciárias com IA em poucos minutos — comece pelo Salário-Maternidade ou pela IA Geral.',
        ],
        5: [
          'Advogados economizam horas por peça com modelos prontos, formatação automática e jurisprudência à mão.',
          'Sua primeira petição está a dois cliques de distância.',
        ],
        10: [
          'Ainda não gerou nenhuma petição. Se travou em algum ponto, responda este e-mail ou fale com o suporte — a gente te ajuda.',
        ],
      }
      out.push({
        userId: law.id,
        email,
        nome,
        tipo: 'primeira_peticao',
        etapa,
        ctaHref: '/agentes',
        ctaLabel: etapa === 10 ? 'Abrir Marple' : 'Gerar petição',
        subject: assuntos[etapa] || 'Gere sua primeira petição',
        paragrafos: paragrafos[etapa] || [],
        motivo: `0 petições há ${diasCadastro}d (etapa ${etapa}d)`,
      })
    }
  }

  // C) Trial acabando — 2 dias antes e no dia
  const plan = String(law.plan || 'trial').toLowerCase()
  if (plan === 'trial' && law.trial_expires_at) {
    // diasDesde(expires, agora) = agora - expires → 0 no dia do fim; -2 se faltam 2 dias.
    const delta = diasDesde(law.trial_expires_at, agora)
    if (delta !== null && delta <= 0) {
      const diasAteFim = -delta
      const etapasTrial: Array<{ etapa: 2 | 0; match: boolean }> = [
        { etapa: 2, match: diasAteFim === 2 },
        { etapa: 0, match: diasAteFim === 0 },
      ]
      for (const t of etapasTrial) {
        if (!t.match) continue
        if (jaEnviado(prevSet, law.id, 'trial_acabando', t.etapa)) continue
        out.push({
          userId: law.id,
          email,
          nome,
          tipo: 'trial_acabando',
          etapa: t.etapa,
          ctaHref: '/assinatura',
          ctaLabel: 'Assinar agora',
          subject:
            t.etapa === 0
              ? 'Seu teste grátis no Marple termina hoje'
              : 'Seu teste grátis termina em 2 dias',
          paragrafos:
            t.etapa === 0
              ? [
                  'Seu período de trial acaba hoje. Assine para continuar gerando petições e mantendo seus clientes no Marple.',
                ]
              : [
                  'Faltam 2 dias para o fim do seu trial. Assine um plano e continue com petições ilimitadas conforme o pacote escolhido.',
                ],
          motivo: `Trial acaba em ${diasAteFim}d (etapa ${t.etapa})`,
        })
      }
    }
  }

  // D) Inativo — usou antes, 14 dias sem gerar
  if (docsCount > 0 && diasSemDoc !== null && diasSemDoc >= 14) {
    if (!jaEnviado(prevSet, law.id, 'inativo', 14)) {
      out.push({
        userId: law.id,
        email,
        nome,
        tipo: 'inativo',
        etapa: 14,
        ctaHref: '/dashboard',
        ctaLabel: 'Voltar ao Marple',
        subject: 'Sentimos sua falta no Marple',
        paragrafos: [
          'Há um tempo você não gera petições por aqui. Voltamos com melhorias contínuas na IA e nos modelos previdenciários.',
          'Quando quiser, sua conta está pronta — é só entrar.',
        ],
        motivo: `Inativo: última petição há ${diasSemDoc}d`,
      })
    }
  }

  return out
}

/**
 * Escolhe no máximo 1 lembrete por usuário/dia, com prioridade
 * cadastro > primeira petição > trial > inativo.
 * Se já houve envio de lembrete hoje, pula.
 */
export function selecionarLembretesDoDia(opts: {
  lawyers: LawyerLembreteRow[]
  docsByLawyer: Map<string, DocMeta>
  previos: EnvioPrevio[]
  agora?: Date
}): LembreteCandidato[] {
  const agora = opts.agora || new Date()
  const hoje = diaBrasilia(agora)
  const prevSet = new Set(
    opts.previos.map((p) => chavePrev(p.user_id, p.tipo, p.etapa))
  )

  const escolhidos: LembreteCandidato[] = []

  for (const law of opts.lawyers) {
    if (enviouHoje(opts.previos, law.id, hoje)) continue

    const cands = candidatosParaLawyer(
      law,
      opts.docsByLawyer.get(law.id),
      prevSet,
      agora
    )
    if (cands.length === 0) continue

    cands.sort((a, b) => {
      const p = PRIORIDADE_TIPO[b.tipo] - PRIORIDADE_TIPO[a.tipo]
      if (p !== 0) return p
      return a.etapa - b.etapa // menor etapa (mais antiga na sequência) primeiro
    })

    escolhidos.push(cands[0])
  }

  return escolhidos
}

export const LAWYER_SELECT_LEMBRETES =
  'id, email, name, created_at, plan, trial_expires_at, receber_lembretes, role, is_super_admin, whatsapp, phone, cidade, estado, oab_number, oab_uf, cpf, signature_url, endereco_mesmo_escritorio, atuo_sem_sociedade, endereco_cep, endereco_logradouro, endereco, endereco_cidade, endereco_uf, cep, office_id, office_name'
