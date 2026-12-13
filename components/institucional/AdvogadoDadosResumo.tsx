'use client'

import Link from 'next/link'
import { Pencil } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { formatarCpfExibicao } from '@/lib/documentos-pastas'

type Props = {
  me: Record<string, unknown>
  form: Record<string, unknown>
  isLight: boolean
}

function linha(label: string, valor: string | null | undefined) {
  const v = String(valor || '').trim()
  if (!v) return null
  return (
    <div className="flex flex-col sm:flex-row sm:gap-3 py-2 border-b border-white/5 last:border-0">
      <span className="text-xs font-medium sm:w-36 flex-shrink-0" style={{ color: '#888' }}>
        {label}
      </span>
      <span className="text-sm" style={{ color: 'inherit' }}>
        {v}
      </span>
    </div>
  )
}

export function AdvogadoDadosResumo({ me, form, isLight }: Props) {
  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const nome = String(form.name || me.name || '').trim()
  const cpf = formatarCpfExibicao(String(form.cpf || me.cpf || ''))
  const email = String(form.email || me.email || '').trim()
  const phone = String(form.phone || me.phone || '').trim()
  const oab = String(form.oab || me.oab || '').trim()
  const cidade = String(form.cidade || form.endereco_cidade || me.cidade || '').trim()
  const uf = String(form.estado || form.endereco_uf || me.estado || '').trim()
  const local = [cidade, uf].filter(Boolean).join('/')

  return (
    <GlassCard intensity={0.3} style={{ padding: 28 }}>
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-4">
        <div>
          <h2 className="font-bold text-lg" style={{ color: title }}>
            Seus dados profissionais
          </h2>
          <p className="text-xs mt-1" style={{ color: muted }}>
            O cadastro completo fica em Configurações → Meus dados. Aqui você vê um resumo e segue o
            fluxo institucional.
          </p>
        </div>
        <Link
          href="/configuracoes?tab=pessoal"
          className="btn-gold inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap"
        >
          <Pencil size={15} aria-hidden />
          Editar em Meus dados
        </Link>
      </div>

      <div style={{ color: title }}>
        {linha('Nome', nome || '—')}
        {linha('E-mail', email)}
        {linha('CPF', cpf)}
        {linha('Telefone / WhatsApp', phone)}
        {linha('OAB (principal)', oab)}
        {linha('Cidade / UF', local)}
      </div>

      <p className="text-xs mt-4" style={{ color: muted }}>
        OABs adicionais e especialidade:{' '}
        <Link href="/configuracoes?tab=profissional" style={{ color: '#D4AF37' }}>
          Configurações → Profissional
        </Link>
        .
      </p>
    </GlassCard>
  )
}