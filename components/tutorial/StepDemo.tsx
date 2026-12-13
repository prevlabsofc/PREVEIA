'use client'

import { useMemo } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

export type StepDemoKind =
  | 'welcome'
  | 'ia'
  | 'peticao'
  | 'clientes'
  | 'modelos'
  | 'tarefas'
  | 'chat'
  | 'escritorio'
  | 'consumo'
  | 'generic'

export function demoKindForStepId(id: string): StepDemoKind {
  if (id === 'boas-vindas') return 'welcome'
  if (id.startsWith('ia') || id === 'ia-geral') return 'ia'
  if (id.startsWith('pet') || id === 'peticao') return 'peticao'
  if (id.startsWith('cli') || id === 'clientes') return 'clientes'
  if (id === 'modelos') return 'modelos'
  if (id.startsWith('tar') || id === 'tarefas') return 'tarefas'
  if (id.startsWith('chat')) return 'chat'
  if (id.startsWith('esc') || id === 'escritorio') return 'escritorio'
  if (id === 'consumo') return 'consumo'
  return 'generic'
}

type Props = {
  kind: StepDemoKind
  isLight: boolean
  /** null = ilustração; número = consumo real de petições. */
  peticoesUsadas?: number | null
}

export function StepDemo({ kind, isLight, peticoesUsadas = null }: Props) {
  const reduce = useReducedMotion()
  const c = useMemo(
    () =>
      isLight
        ? {
            frame: '#F7F4EA',
            frameBorder: '#E8D9A8',
            pane: '#FFFFFF',
            ink: '#1E1E1E',
            muted: '#8A8A8A',
            line: '#EDE6D0',
            gold: '#D4AF37',
            goldSoft: 'rgba(212,175,55,0.18)',
            bubble: '#F3E9C8',
            bubbleAlt: '#EEF2F7',
          }
        : {
            frame: '#1A1914',
            frameBorder: 'rgba(212,175,55,0.28)',
            pane: '#10100C',
            ink: '#F5F5F5',
            muted: '#8F8F8F',
            line: 'rgba(255,255,255,0.08)',
            gold: '#D4AF37',
            goldSoft: 'rgba(212,175,55,0.2)',
            bubble: 'rgba(212,175,55,0.18)',
            bubbleAlt: 'rgba(255,255,255,0.06)',
          },
    [isLight],
  )

  return (
    <div
      className="relative w-full overflow-hidden rounded-xl"
      style={{
        height: 160,
        background: c.frame,
        border: `1px solid ${c.frameBorder}`,
      }}
      aria-hidden
    >
      {kind === 'welcome' && <WelcomeDemo c={c} reduce={!!reduce} />}
      {kind === 'ia' && <IaDemo c={c} reduce={!!reduce} />}
      {kind === 'peticao' && <PeticaoDemo c={c} reduce={!!reduce} />}
      {kind === 'clientes' && <ClientesDemo c={c} reduce={!!reduce} />}
      {kind === 'modelos' && <ModelosDemo c={c} reduce={!!reduce} />}
      {kind === 'tarefas' && <TarefasDemo c={c} reduce={!!reduce} />}
      {kind === 'chat' && <ChatDemo c={c} reduce={!!reduce} />}
      {kind === 'escritorio' && <EscritorioDemo c={c} reduce={!!reduce} />}
      {kind === 'consumo' && (
        <ConsumoDemo c={c} reduce={!!reduce} peticoesUsadas={peticoesUsadas} />
      )}
      {kind === 'generic' && <GenericDemo c={c} reduce={!!reduce} />}
    </div>
  )
}

type Palette = {
  frame: string
  frameBorder: string
  pane: string
  ink: string
  muted: string
  line: string
  gold: string
  goldSoft: string
  bubble: string
  bubbleAlt: string
}

function MiniChrome({ c, title }: { c: Palette; title: string }) {
  return (
    <div
      className="flex items-center gap-1.5 px-3 h-7 border-b"
      style={{ borderColor: c.line, background: c.pane }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: '#E57373' }} />
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: '#F0C14B' }} />
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: '#81C784' }} />
      <span className="ml-2 text-[10px] font-semibold truncate" style={{ color: c.muted }}>
        {title}
      </span>
    </div>
  )
}

function WelcomeDemo({ c, reduce }: { c: Palette; reduce: boolean }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-2 px-4">
      <motion.div
        className="h-10 w-10 rounded-xl flex items-center justify-center text-sm font-black"
        style={{ background: c.goldSoft, color: c.gold, border: `1px solid ${c.gold}` }}
        animate={reduce ? undefined : { scale: [1, 1.04, 1] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
      >
        M
      </motion.div>
      <p className="text-[12px] font-bold" style={{ color: c.ink }}>
        Marple
      </p>
      <p className="text-[10px]" style={{ color: c.muted }}>
        Tour rápido do essencial
      </p>
    </div>
  )
}

function IaDemo({ c, reduce }: { c: Palette; reduce: boolean }) {
  const phrase = 'Buscar docs do cliente João'
  return (
    <div className="h-full flex flex-col">
      <MiniChrome c={c} title="Marple IA" />
      <div className="flex-1 px-3 py-2 flex flex-col gap-2">
        <motion.div
          className="self-start max-w-[78%] rounded-lg px-2.5 py-1.5 text-[10px] leading-snug"
          style={{ background: c.bubbleAlt, color: c.ink }}
          initial={reduce ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.35 }}
        >
          Encontrei 3 documentos recentes.
        </motion.div>
        <div
          className="mt-auto rounded-lg px-2.5 py-2 text-[10px] flex items-center gap-1"
          style={{ background: c.pane, border: `1px solid ${c.line}`, color: c.ink }}
        >
          {reduce ? (
            phrase
          ) : (
            <motion.span
              initial={{ width: 0 }}
              animate={{ width: 'auto' }}
              transition={{ duration: 1.6, ease: 'linear', repeat: Infinity, repeatDelay: 1.2 }}
              className="overflow-hidden whitespace-nowrap inline-block"
            >
              {phrase}
            </motion.span>
          )}
          {!reduce && (
            <motion.span
              animate={{ opacity: [1, 0, 1] }}
              transition={{ duration: 0.9, repeat: Infinity }}
              style={{ color: c.gold }}
            >
              |
            </motion.span>
          )}
        </div>
      </div>
    </div>
  )
}

function PeticaoDemo({ c, reduce }: { c: Palette; reduce: boolean }) {
  return (
    <div className="h-full flex flex-col">
      <MiniChrome c={c} title="Gerar petição" />
      <div className="flex-1 px-3 py-2.5 flex items-center gap-3">
        <motion.button
          type="button"
          className="relative shrink-0 rounded-lg px-3 py-2 text-[10px] font-bold"
          style={{ background: c.gold, color: '#1A1508' }}
          animate={reduce ? undefined : { scale: [1, 1.03, 1] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
        >
          Gerar
        </motion.button>
        <div
          className="flex-1 h-[92px] rounded-lg p-2 overflow-hidden"
          style={{ background: c.pane, border: `1px solid ${c.line}` }}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <motion.div
              key={i}
              className="h-1.5 rounded-full mb-1.5"
              style={{
                background: i === 0 ? c.goldSoft : c.line,
                width: `${70 - i * 8}%`,
              }}
              initial={reduce ? false : { opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.25 + i * 0.18, duration: 0.35, repeat: Infinity, repeatDelay: 2.2 }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function ClientesDemo({ c, reduce }: { c: Palette; reduce: boolean }) {
  return (
    <div className="h-full flex flex-col">
      <MiniChrome c={c} title="Clientes" />
      <div className="flex-1 px-3 py-2.5 space-y-2">
        {['Maria Silva', 'João Pereira', 'Ana Costa'].map((name, i) => (
          <motion.div
            key={name}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5"
            style={{ background: c.pane, border: `1px solid ${c.line}` }}
            initial={reduce ? false : { opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.15, duration: 0.35 }}
          >
            <span
              className="h-5 w-5 rounded-full text-[9px] font-bold flex items-center justify-center"
              style={{ background: c.goldSoft, color: c.gold }}
            >
              {name[0]}
            </span>
            <span className="text-[10px] font-medium" style={{ color: c.ink }}>
              {name}
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function ModelosDemo({ c, reduce }: { c: Palette; reduce: boolean }) {
  return (
    <div className="h-full flex flex-col">
      <MiniChrome c={c} title="Modelos" />
      <div className="flex-1 px-3 py-3 flex gap-2">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="flex-1 rounded-lg p-2"
            style={{ background: c.pane, border: `1px solid ${i === 1 ? c.gold : c.line}` }}
            animate={reduce || i !== 1 ? undefined : { y: [0, -3, 0] }}
            transition={{ duration: 1.6, repeat: Infinity }}
          >
            <div className="h-1.5 w-8 rounded mb-2" style={{ background: c.goldSoft }} />
            <div className="h-1 w-full rounded mb-1" style={{ background: c.line }} />
            <div className="h-1 rounded mb-1" style={{ background: c.line, width: '80%' }} />
            <div className="h-1 rounded" style={{ background: c.line, width: '60%' }} />
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function TarefasDemo({ c, reduce }: { c: Palette; reduce: boolean }) {
  return (
    <div className="h-full flex flex-col">
      <MiniChrome c={c} title="Tarefas" />
      <div className="flex-1 px-3 py-2.5 grid grid-cols-2 gap-2">
        <div>
          <p className="text-[9px] font-semibold mb-1.5" style={{ color: c.muted }}>
            A fazer
          </p>
          <div className="relative h-14">
            {!reduce && (
              <motion.div
                className="absolute inset-x-0 top-0 rounded-lg px-2 py-2 text-[10px] font-medium"
                style={{ background: c.pane, border: `1px solid ${c.line}`, color: c.ink }}
                animate={{
                  x: ['0%', '110%'],
                  opacity: [1, 1, 0],
                }}
                transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 0.8, ease: 'easeInOut' }}
              >
                Prazo INSS
              </motion.div>
            )}
          </div>
        </div>
        <div>
          <p className="text-[9px] font-semibold mb-1.5" style={{ color: c.muted }}>
            Concluída
          </p>
          <motion.div
            className="rounded-lg px-2 py-2 text-[10px] font-medium"
            style={{ background: c.goldSoft, border: `1px solid ${c.gold}`, color: c.ink }}
            initial={reduce ? false : { opacity: 0.35 }}
            animate={reduce ? undefined : { opacity: [0.35, 0.35, 1] }}
            transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 0.8 }}
          >
            Prazo INSS
          </motion.div>
        </div>
      </div>
    </div>
  )
}

function ChatDemo({ c, reduce }: { c: Palette; reduce: boolean }) {
  const msgs = [
    { me: false, t: 'Protocolou o recurso?' },
    { me: true, t: 'Sim, às 14h.' },
    { me: false, t: 'Perfeito, obrigada!' },
  ]
  return (
    <div className="h-full flex flex-col">
      <MiniChrome c={c} title="Chat interno" />
      <div className="flex-1 px-3 py-2 flex flex-col justify-end gap-1.5 overflow-hidden">
        {msgs.map((m, i) => (
          <motion.div
            key={i}
            className={`max-w-[78%] rounded-lg px-2 py-1 text-[10px] leading-snug ${
              m.me ? 'self-end' : 'self-start'
            }`}
            style={{
              background: m.me ? c.bubble : c.bubbleAlt,
              color: c.ink,
            }}
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              delay: i * 0.35,
              duration: 0.4,
              repeat: Infinity,
              repeatDelay: 2.4,
            }}
          >
            {m.t}
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function EscritorioDemo({ c, reduce }: { c: Palette; reduce: boolean }) {
  return (
    <div className="h-full flex flex-col">
      <MiniChrome c={c} title="Escritório" />
      <div className="flex-1 relative">
        <svg viewBox="0 0 320 120" className="absolute inset-0 w-full h-full">
          <motion.line
            x1="160"
            y1="36"
            x2="70"
            y2="88"
            stroke={c.gold}
            strokeWidth="1.5"
            strokeLinecap="round"
            initial={reduce ? false : { pathLength: 0, opacity: 0.3 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.1, repeat: Infinity, repeatDelay: 1.4 }}
          />
          <motion.line
            x1="160"
            y1="36"
            x2="250"
            y2="88"
            stroke={c.gold}
            strokeWidth="1.5"
            strokeLinecap="round"
            initial={reduce ? false : { pathLength: 0, opacity: 0.3 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.1, delay: 0.15, repeat: Infinity, repeatDelay: 1.4 }}
          />
          <rect x="118" y="18" width="84" height="28" rx="8" fill={c.goldSoft} stroke={c.gold} />
          <text x="160" y="36" textAnchor="middle" fontSize="10" fontWeight="700" fill={c.ink}>
            Matriz
          </text>
          <rect x="28" y="78" width="84" height="26" rx="8" fill={c.pane} stroke={c.line} />
          <text x="70" y="95" textAnchor="middle" fontSize="9" fill={c.muted}>
            Filial SP
          </text>
          <rect x="208" y="78" width="84" height="26" rx="8" fill={c.pane} stroke={c.line} />
          <text x="250" y="95" textAnchor="middle" fontSize="9" fill={c.muted}>
            Filial RJ
          </text>
        </svg>
      </div>
    </div>
  )
}

function ConsumoDemo({
  c,
  reduce,
  peticoesUsadas,
}: {
  c: Palette
  reduce: boolean
  peticoesUsadas?: number | null
}) {
  const real = typeof peticoesUsadas === 'number'
  const usado = real ? peticoesUsadas : 0
  const limiteIlustrativo = 5
  const pct = real
    ? Math.min(100, (usado / Math.max(limiteIlustrativo, usado || 1)) * 100)
    : 40
  return (
    <div className="h-full flex flex-col">
      <MiniChrome c={c} title="Consumo e plano" />
      <div className="flex-1 px-4 py-4 flex flex-col justify-center gap-3">
        <div className="flex justify-between text-[10px]">
          <span style={{ color: c.muted }}>
            {real ? 'Uso do plano' : 'Ilustração — uso do plano'}
          </span>
          <span style={{ color: c.gold }} className="font-bold">
            {real ? `${usado} petições` : '—'}
          </span>
        </div>
        <div className="h-2 rounded-full overflow-hidden" style={{ background: c.line }}>
          <motion.div
            className="h-full rounded-full"
            style={{ background: `linear-gradient(90deg, ${c.gold}, #F0D060)` }}
            initial={reduce ? { width: `${pct}%` } : { width: '8%' }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 1.2, ease: 'easeOut' }}
          />
        </div>
        <p className="text-[10px]" style={{ color: c.muted }}>
          {real
            ? usado <= 0
              ? 'Nenhuma petição ainda neste ciclo'
              : `${usado} petição${usado === 1 ? '' : 'ões'} gerada${usado === 1 ? '' : 's'}`
            : 'Dados reais aparecem no card Consumo da sidebar'}
        </p>
      </div>
    </div>
  )
}

function GenericDemo({ c, reduce }: { c: Palette; reduce: boolean }) {
  return (
    <div className="h-full flex items-center justify-center">
      <motion.div
        className="h-12 w-12 rounded-2xl"
        style={{ background: c.goldSoft, border: `1px solid ${c.gold}` }}
        animate={reduce ? undefined : { rotate: [0, 4, -4, 0] }}
        transition={{ duration: 2.4, repeat: Infinity }}
      />
    </div>
  )
}
