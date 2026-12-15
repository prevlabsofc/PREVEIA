'use client'
import { showToast } from '@/lib/ui/toast'
import { fetchJson } from '@/lib/http'

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  Check,
  ChevronDown,
  Copy,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { RoleTag } from '@/components/institucional/RoleTag'
import { LargeModal } from '@/components/ui/LargeModal'
import { PersonAvatar } from '@/components/avatar/PersonAvatar'
import { RoleColorLegend } from '@/components/avatar/RoleColorLegend'
import { rotuloPapel } from '@/lib/papeis/rotulos'
import { urlFotoPerfil } from '@/lib/selfie/upload'
import type { OfficeRoleRow } from '@/lib/permissions/can'
import { can, type CanContext } from '@/lib/permissions/can'
import {
  formatCountdown,
  inviteIsExpired,
  OFFICE_INVITE_LINK_TTL_MINUTES,
} from '@/lib/office-invites'
import { salvarEscritorioRpc } from '@/lib/salvar-escritorio'

type LimiteUsuariosAviso = {
  message: string
  usados?: number
  limite?: number
  upgradeNome?: string
  planNome?: string
  codigo?: string
}

function toastEquipe(msg: string, tipo: 'ok' | 'aviso' | 'erro' = 'ok') {
  showToast(msg, tipo === 'ok' ? 'ok' : tipo === 'erro' ? 'erro' : 'aviso')
}

export type EquipeMember = {
  lawyer_id: string
  name: string
  email: string
  oab_number: string
  oab_uf: string
  role: 'dono' | 'advogado'
  role_id: string | null
  role_nome?: string | null
  role_cor?: string | null
  /** office_roles.nivel — usado para ordenar a lista (maior = mais alto). */
  role_nivel?: number | null
  selfie_url?: string | null
  /** Nome da unidade (matriz/filial), quando o grupo tem filiais. */
  unidade?: string | null
}

export type InviteRow = {
  /** Chave real de office_invites (não há coluna `id` em produção). */
  code: string
  email: string | null
  role_id: string | null
  invite_type: string
  status: string
  expires_at: string | null
  created_at: string
  used: boolean
}

type Props = {
  supabase: SupabaseClient
  officeId: string
  meId: string
  members: EquipeMember[]
  roles: OfficeRoleRow[]
  invites: InviteRow[]
  teamName: string
  isDono: boolean
  canCtx: CanContext
  isLight: boolean
  onReload: () => void
  onTeamNameSaved: (name: string) => void
  onMemberRoleChanged: () => void
  onOpenMember: (lawyerId: string) => void
}

function statusLabel(s: string, expiresAt: string | null, nowMs: number): string {
  if (s === 'aceito') return 'Aceito'
  if (s === 'revogado') return 'Revogado'
  if (inviteIsExpired(s, expiresAt, nowMs)) return 'Expirado'
  return 'Pendente'
}

function useNowTick(active: boolean, intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [active, intervalMs])
  return now
}

export function EquipeTab({
  supabase,
  officeId,
  meId,
  members,
  roles,
  invites,
  teamName,
  isDono,
  canCtx,
  isLight,
  onReload,
  onTeamNameSaved,
  onMemberRoleChanged,
  onOpenMember,
}: Props) {
  const podeConvidar = can(canCtx, 'invite_members')
  const podeGerenciar = podeConvidar
  const [limiteUsuarios, setLimiteUsuarios] = useState<LimiteUsuariosAviso | null>(
    null,
  )
  const [ultimoLink, setUltimoLink] = useState<string | null>(null)
  const title = isLight ? '#1E1E1E' : '#fff'

  function tratarErroConvite(data: Record<string, unknown>, fallback: string) {
    if (
      data.codigo === 'limite_usuarios_plano' ||
      data.error === 'limite_usuarios_plano' ||
      data.erro === 'limite_usuarios_plano' ||
      data.codigo === 'equipe_plano_indisponivel' ||
      data.error === 'equipe_plano_indisponivel' ||
      data.erro === 'equipe_plano_indisponivel'
    ) {
      setLimiteUsuarios({
        message: String(data.message || fallback),
        usados: typeof data.usados === 'number' ? data.usados : undefined,
        limite: typeof data.limite === 'number' ? data.limite : undefined,
        planNome:
          typeof data.planNome === 'string' && data.planNome
            ? data.planNome
            : undefined,
        codigo: String(data.codigo || data.error || data.erro || ''),
        upgradeNome: String(
          data.upgradeNome ||
            (data.codigo === 'equipe_plano_indisponivel' ||
            data.error === 'equipe_plano_indisponivel'
              ? 'Pequeno'
              : 'Médio'),
        ),
      })
      return
    }
    const codigo = String(data.codigo || data.error || data.erro || '')
    if (
      codigo === 'supabase_admin_key_invalid' ||
      codigo === 'supabase_admin_config' ||
      codigo === 'convite_falhou' ||
      /unregistered\s+api\s+key/i.test(
        String(data.error || data.erro || data.message || ''),
      )
    ) {
      toastEquipe(
        'Não foi possível gerar o convite agora. Tente novamente em instantes.',
        'aviso',
      )
      return
    }
    toastEquipe(
      String(data.message || data.erro || data.error || fallback),
      'aviso',
    )
  }
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const inputCls = 'w-full px-4 rounded-xl text-sm outline-none'
  const inputStyle: CSSProperties = {
    height: 44,
    background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)',
    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.08)',
    color: title,
  }

  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(teamName)
  const [savingName, setSavingName] = useState(false)

  const rolesNaoCeo = useMemo(() => roles.filter((r) => !r.is_system), [roles])
  const defaultRoleId =
    rolesNaoCeo.find((r) => r.nome.toLowerCase() === 'advogado')?.id || rolesNaoCeo[0]?.id || ''

  const [emailInvite, setEmailInvite] = useState('')
  const [emailRoleId, setEmailRoleId] = useState(defaultRoleId)
  const [sendingEmail, setSendingEmail] = useState(false)

  const [linkRoleId, setLinkRoleId] = useState(defaultRoleId)
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    if (defaultRoleId) {
      setEmailRoleId((prev) => prev || defaultRoleId)
      setLinkRoleId((prev) => prev || defaultRoleId)
    }
  }, [defaultRoleId])
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null)
  const [historicoAberto, setHistoricoAberto] = useState(false)
  const [limpandoExpirados, setLimpandoExpirados] = useState(false)

  const hasLinkCountdown = invites.some(
    (i) =>
      i.invite_type === 'link' &&
      i.status !== 'aceito' &&
      i.status !== 'revogado' &&
      !!i.expires_at
  )
  const nowMs = useNowTick(hasLinkCountdown)

  const { pendentes, historico } = useMemo(() => {
    const pend: InviteRow[] = []
    const hist: InviteRow[] = []
    for (const inv of invites) {
      const st = statusLabel(inv.status, inv.expires_at, nowMs)
      if (st === 'Pendente') pend.push(inv)
      else hist.push(inv)
    }
    return { pendentes: pend, historico: hist }
  }, [invites, nowMs])

  async function salvarNome() {
    if (!isDono) return
    setSavingName(true)
    const nome = nameDraft.trim() || 'Equipe'
    const { error } = await salvarEscritorioRpc(supabase, { team_name: nome })
    setSavingName(false)
    if (error) {
      showToast(error)
      return
    }
    onTeamNameSaved(nome)
    setEditingName(false)
  }

  async function mudarCargo(lawyerId: string, roleId: string) {
    if (!podeGerenciar) return
    const role = roles.find((r) => r.id === roleId)
    if (!role) return
    const memberRole = role.is_system ? 'dono' : 'advogado'
    if (memberRole !== 'dono') {
      const donos = members.filter((m) => m.role === 'dono')
      const alvo = members.find((m) => m.lawyer_id === lawyerId)
      if (alvo?.role === 'dono' && donos.length <= 1) {
        showToast('Não é possível remover o único sócio fundador do escritório.')
        return
      }
    }
    const { error } = await supabase
      .from('office_members')
      .update({ role_id: roleId, role: memberRole })
      .eq('office_id', officeId)
      .eq('lawyer_id', lawyerId)
    if (error) {
      showToast(error.message)
      return
    }
    if (memberRole === 'dono') {
      await supabase.from('lawyers').update({ office_role: 'owner' }).eq('id', lawyerId)
      await supabase.from('offices').update({ owner_id: lawyerId }).eq('id', officeId)
    } else {
      await supabase.from('lawyers').update({ office_role: 'member' }).eq('id', lawyerId)
    }
    onMemberRoleChanged()
  }

  async function removerMembro(lawyerId: string) {
    if (!podeConvidar) return
    if (lawyerId === meId) {
      showToast('Use a opção de sair do escritório na sua conta.')
      return
    }
    const m = members.find((x) => x.lawyer_id === lawyerId)
    if (m?.role === 'dono') {
      showToast('Não é possível remover o sócio fundador.')
      return
    }
    if (!confirm(`Remover ${m?.name || 'membro'} da equipe?`)) return
    const { error } = await supabase
      .from('office_members')
      .delete()
      .eq('office_id', officeId)
      .eq('lawyer_id', lawyerId)
    if (error) {
      showToast(error.message)
      return
    }
    await supabase.from('lawyers').update({ office_id: null, office_role: null }).eq('id', lawyerId)
    onReload()
  }

  async function enviarConviteEmail() {
    if (!podeConvidar) return
    const email = emailInvite.trim().toLowerCase()
    if (!email || !email.includes('@')) {
      toastEquipe('Informe um e-mail válido.', 'aviso')
      return
    }
    setSendingEmail(true)
    try {
      const result = await fetchJson<Record<string, unknown>>('/api/convites/enviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          officeId,
          email,
          roleId: emailRoleId || null,
          tipo: 'email',
        }),
        friendlyError: 'Não foi possível enviar o convite. Tente novamente.',
      })
      if (!result.ok) {
        tratarErroConvite(
          (result.data ?? { erro: result.error.friendlyMessage }) as Record<string, unknown>,
          'Falha ao enviar',
        )
        return
      }
      const data = result.data
      setEmailInvite('')
      onReload()
      if (data.aviso) toastEquipe(String(data.aviso), 'aviso')
      else toastEquipe('Convite enviado por e-mail.')
    } catch {
      toastEquipe('Não foi possível enviar o convite. Tente novamente.', 'erro')
    } finally {
      setSendingEmail(false)
    }
  }

  async function gerarLink(opts?: { regenerarDe?: string; roleId?: string | null }) {
    if (!podeConvidar) return
    setGenerating(true)
    if (opts?.regenerarDe) setBusyInviteId(opts.regenerarDe)
    try {
      const result = await fetchJson<Record<string, unknown>>('/api/convites/enviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          officeId,
          roleId: opts?.roleId ?? (linkRoleId || null),
          tipo: 'link',
          regenerarDe: opts?.regenerarDe || undefined,
        }),
        friendlyError: 'Não foi possível gerar o convite. Tente novamente.',
      })
      if (!result.ok) {
        tratarErroConvite(
          (result.data ?? { erro: result.error.friendlyMessage }) as Record<string, unknown>,
          'Falha ao gerar link',
        )
        return
      }
      const data = result.data
      onReload()
      if (typeof data.link === 'string') {
        setUltimoLink(data.link)
        await navigator.clipboard.writeText(data.link)
        setCopiedId(String(data.code || data.id || 'new'))
        setTimeout(() => setCopiedId(null), 2000)
        toastEquipe('Link gerado e copiado. Válido por 10 minutos.')
      }
    } catch {
      toastEquipe(
        'Não foi possível gerar o convite. Tente novamente.',
        'erro',
      )
    } finally {
      setGenerating(false)
      setBusyInviteId(null)
    }
  }

  function linkDoConvite(inv: InviteRow) {
    return `${typeof window !== 'undefined' ? window.location.origin : ''}/convite/${inv.code}`
  }

  function whatsappShareUrl(link: string) {
    const texto = `Convite para a equipe no Marple (válido por ${OFFICE_INVITE_LINK_TTL_MINUTES} min):\n${link}`
    return `https://wa.me/?text=${encodeURIComponent(texto)}`
  }

  async function copiarInvite(inv: InviteRow) {
    const link = linkDoConvite(inv)
    await navigator.clipboard.writeText(link)
    setCopiedId(inv.code)
    setTimeout(() => setCopiedId(null), 2000)
  }

  async function revogar(inv: InviteRow) {
    if (!podeConvidar) return
    setBusyInviteId(inv.code)
    const { error } = await supabase
      .from('office_invites')
      .update({ status: 'revogado', revoked_at: new Date().toISOString() })
      .eq('code', inv.code)
    setBusyInviteId(null)
    if (error) showToast(error.message)
    else onReload()
  }

  async function reenviar(inv: InviteRow) {
    if (!podeConvidar || !inv.email) return
    setBusyInviteId(inv.code)
    try {
      const result = await fetchJson<Record<string, unknown>>('/api/convites/enviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          officeId,
          email: inv.email,
          roleId: inv.role_id,
          tipo: 'email',
          reenviarDe: inv.code,
        }),
        friendlyError: 'Não foi possível reenviar o convite. Tente novamente.',
      })
      if (!result.ok) {
        tratarErroConvite(
          (result.data ?? { erro: result.error.friendlyMessage }) as Record<string, unknown>,
          'Falha ao reenviar',
        )
        return
      }
      const data = result.data
      onReload()
      if (data.aviso) toastEquipe(String(data.aviso), 'aviso')
      else toastEquipe('Convite reenviado.')
    } catch {
      toastEquipe('Não foi possível reenviar o convite. Tente novamente.', 'erro')
    } finally {
      setBusyInviteId(null)
    }
  }

  async function limparExpirados() {
    if (!podeConvidar) return
    const ids = historico
      .filter((inv) => statusLabel(inv.status, inv.expires_at, nowMs) === 'Expirado')
      .map((inv) => inv.code)
    if (!ids.length) {
      toastEquipe('Nenhum convite expirado para limpar.', 'aviso')
      return
    }
    if (!confirm(`Remover ${ids.length} convite(s) expirado(s) da lista?`)) return
    setLimpandoExpirados(true)
    const { error } = await supabase.from('office_invites').delete().in('code', ids).eq('office_id', officeId)
    setLimpandoExpirados(false)
    if (error) toastEquipe(error.message, 'aviso')
    else {
      toastEquipe('Convites expirados removidos.')
      onReload()
    }
  }

  function tituloConvite(inv: InviteRow, roleNome: string): string {
    const quem = inv.email?.trim() || (inv.invite_type === 'link' ? 'Link aberto' : 'Convite')
    return roleNome && roleNome !== '—' ? `${quem} · ${roleNome}` : quem
  }

  function renderInviteRow(inv: InviteRow) {
    const st = statusLabel(inv.status, inv.expires_at, nowMs)
    const roleNome =
      rotuloPapel(roles.find((r) => r.id === inv.role_id)?.nome) || '—'
    const link = linkDoConvite(inv)
    const isLink = inv.invite_type === 'link'
    const msLeft = inv.expires_at ? new Date(inv.expires_at).getTime() - nowMs : null
    const countdown =
      isLink && st === 'Pendente' && msLeft != null ? formatCountdown(msLeft) : null

    return (
      <div
        key={inv.code}
        className="flex flex-wrap items-center gap-3 p-3 rounded-xl text-xs"
        style={{
          background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)',
          border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <div className="flex-1 min-w-[180px]">
          <div style={{ color: title }} className="font-medium">
            {tituloConvite(inv, roleNome)}
          </div>
          <div style={{ color: muted }} className="mt-0.5">
            {st}
            {countdown ? (
              <span
                className="ml-1 font-mono font-semibold"
                style={{ color: msLeft != null && msLeft < 60_000 ? '#ef4444' : '#D4AF37' }}
              >
                · {countdown}
              </span>
            ) : null}
            {!isLink && st === 'Pendente' ? ' · Sem expiração' : ''}
          </div>
          {isLink && st === 'Pendente' && (
            <div className="font-mono truncate mt-1" style={{ color: '#D4AF37' }}>
              {link}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          {st === 'Pendente' && (
            <>
              <button
                type="button"
                onClick={() => void copiarInvite(inv)}
                className="px-2.5 py-1.5 rounded-lg flex items-center gap-1"
                style={{ border: '1px solid rgba(212,175,55,0.3)', color: '#D4AF37' }}
              >
                {copiedId === inv.code ? <Check size={12} /> : <Copy size={12} />}
                Copiar
              </button>
              {isLink && (
                <a
                  href={whatsappShareUrl(link)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-lg flex items-center gap-1"
                  style={{ border: '1px solid rgba(37,211,102,0.35)', color: '#25D366' }}
                >
                  <MessageCircle size={12} /> WhatsApp
                </a>
              )}
              <button
                type="button"
                disabled={busyInviteId === inv.code}
                onClick={() => void revogar(inv)}
                className="px-2.5 py-1.5 rounded-lg"
                style={{ color: '#ef4444' }}
              >
                Revogar
              </button>
            </>
          )}
          {isLink && st === 'Expirado' && (
            <button
              type="button"
              disabled={busyInviteId === inv.code || generating}
              onClick={() => void gerarLink({ regenerarDe: inv.code, roleId: inv.role_id })}
              className="btn-gold px-2.5 py-1.5 rounded-lg flex items-center gap-1"
            >
              {busyInviteId === inv.code ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <RefreshCw size={12} />
              )}
              Gerar novo convite
            </button>
          )}
          {inv.email && (st === 'Pendente' || st === 'Expirado') && (
            <button
              type="button"
              disabled={busyInviteId === inv.code}
              onClick={() => void reenviar(inv)}
              className="px-2.5 py-1.5 rounded-lg flex items-center gap-1"
              style={{ color: muted }}
            >
              <RefreshCw size={12} /> Reenviar
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {podeConvidar && (
        <>
          <div>
            <h2 className="font-bold text-base mb-3" style={{ color: title }}>
              Convidar para a equipe
            </h2>
            <div className="grid lg:grid-cols-2 gap-6">
              <GlassCard intensity={0.3} style={{ padding: 24 }}>
                <div className="flex items-center gap-2 mb-3">
                  <Mail size={16} color="#D4AF37" />
                  <h3 className="font-bold text-sm" style={{ color: title }}>
                    Convite por e-mail
                  </h3>
                </div>
                <p className="text-xs mb-4" style={{ color: muted }}>
                  E-mail + cargo. Válido até ser aceito ou revogado.
                </p>
                <div className="space-y-3">
                  <input
                    type="email"
                    placeholder="email@exemplo.com"
                    className={inputCls}
                    style={inputStyle}
                    value={emailInvite}
                    onChange={(e) => setEmailInvite(e.target.value)}
                  />
                  <select
                    className={inputCls}
                    style={inputStyle}
                    value={emailRoleId}
                    onChange={(e) => setEmailRoleId(e.target.value)}
                  >
                    {rolesNaoCeo.map((r) => (
                      <option key={r.id} value={r.id}>
                        {rotuloPapel(r.nome)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={sendingEmail}
                    onClick={() => void enviarConviteEmail()}
                    className="btn-gold flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm"
                  >
                    {sendingEmail ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <Mail size={15} />
                    )}
                    Enviar
                  </button>
                </div>
              </GlassCard>

              <GlassCard intensity={0.3} style={{ padding: 24 }}>
                <div className="flex items-center gap-2 mb-3">
                  <Link2 size={16} color="#D4AF37" />
                  <h3 className="font-bold text-sm" style={{ color: title }}>
                    Convite por link
                  </h3>
                </div>
                <p className="text-xs mb-4" style={{ color: muted }}>
                  Cargo + gerar link. Válido por {OFFICE_INVITE_LINK_TTL_MINUTES} minutos —
                  copie ou compartilhe no WhatsApp.
                </p>
                <div className="space-y-3">
                  <select
                    className={inputCls}
                    style={inputStyle}
                    value={linkRoleId}
                    onChange={(e) => setLinkRoleId(e.target.value)}
                  >
                    {rolesNaoCeo.map((r) => (
                      <option key={r.id} value={r.id}>
                        {rotuloPapel(r.nome)}
                      </option>
                    ))}
                  </select>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => void gerarLink()}
                      className="btn-gold flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm"
                    >
                      {generating && !busyInviteId ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <Plus size={15} />
                      )}
                      Gerar link
                    </button>
                    {ultimoLink && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(ultimoLink)
                            toastEquipe('Link copiado.')
                          }}
                          className="px-4 py-2.5 rounded-xl text-sm flex items-center gap-1.5"
                          style={{
                            border: '1px solid rgba(212,175,55,0.35)',
                            color: '#D4AF37',
                          }}
                        >
                          <Copy size={14} /> Copiar
                        </button>
                        <a
                          href={whatsappShareUrl(ultimoLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-4 py-2.5 rounded-xl text-sm flex items-center gap-1.5"
                          style={{
                            border: '1px solid rgba(37,211,102,0.35)',
                            color: '#25D366',
                          }}
                        >
                          <MessageCircle size={14} /> WhatsApp
                        </a>
                      </>
                    )}
                  </div>
                </div>
              </GlassCard>
            </div>
          </div>

          <GlassCard intensity={0.25} style={{ padding: 24 }}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="font-bold text-sm" style={{ color: title }}>
                Convites
              </h3>
              {historico.some(
                (inv) => statusLabel(inv.status, inv.expires_at, nowMs) === 'Expirado',
              ) && (
                <button
                  type="button"
                  disabled={limpandoExpirados}
                  onClick={() => void limparExpirados()}
                  className="text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5"
                  style={{
                    color: muted,
                    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.1)',
                  }}
                >
                  {limpandoExpirados ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Trash2 size={12} />
                  )}
                  Limpar expirados
                </button>
              )}
            </div>
            <div className="space-y-2">
              {pendentes.length === 0 && historico.length === 0 && (
                <p className="text-xs" style={{ color: muted }}>
                  Nenhum convite ainda.
                </p>
              )}
              {pendentes.map((inv) => renderInviteRow(inv))}
              {historico.length > 0 && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setHistoricoAberto((v) => !v)}
                    className="flex items-center gap-2 text-xs font-semibold w-full py-2"
                    style={{ color: muted }}
                  >
                    <ChevronDown
                      size={14}
                      style={{
                        transform: historicoAberto ? 'rotate(0deg)' : 'rotate(-90deg)',
                        transition: 'transform 0.15s ease',
                      }}
                    />
                    Histórico ({historico.length})
                  </button>
                  {historicoAberto && (
                    <div className="space-y-2 mt-1">
                      {historico.map((inv) => renderInviteRow(inv))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </GlassCard>
        </>
      )}

      <GlassCard intensity={0.3} style={{ padding: 28 }}>
        <div className="flex flex-wrap items-center gap-3 mb-5">
          <Users size={18} color="#D4AF37" />
          {editingName && isDono ? (
            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
              <input
                className={inputCls}
                style={{ ...inputStyle, maxWidth: 320 }}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                autoFocus
              />
              <button
                type="button"
                disabled={savingName}
                onClick={() => void salvarNome()}
                className="btn-gold px-3 py-2 rounded-xl text-sm"
              >
                {savingName ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingName(false)
                  setNameDraft(teamName)
                }}
                className="px-3 py-2 rounded-xl text-sm"
                style={{
                  border: `1px solid ${isLight ? '#E0E0E0' : 'rgba(255,255,255,0.1)'}`,
                }}
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <>
              <h2 className="font-bold" style={{ color: title }}>
                {teamName || 'Equipe'}
              </h2>
              <span className="text-sm" style={{ color: muted }}>
                ({members.length} {members.length === 1 ? 'membro' : 'membros'})
              </span>
              {isDono && (
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(teamName || 'Equipe')
                    setEditingName(true)
                  }}
                  className="p-1.5 rounded-lg"
                  title="Renomear equipe"
                  style={{ color: muted }}
                >
                  <Pencil size={14} />
                </button>
              )}
            </>
          )}
        </div>

        <RoleColorLegend
          className="mb-4"
          isLight={isLight}
          roles={roles.map((r) => ({ id: r.id, nome: r.nome, cor: r.cor }))}
        />

        <div className="space-y-3">
          {members.map((m) => (
            <div
              key={m.lawyer_id}
              role="button"
              tabIndex={0}
              onClick={() => onOpenMember(m.lawyer_id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onOpenMember(m.lawyer_id)
                }
              }}
              className="flex flex-wrap items-center gap-3 p-4 rounded-2xl cursor-pointer transition-opacity hover:opacity-90"
              style={{
                background: isLight ? '#FFFFFF' : 'rgba(255,255,255,0.02)',
                border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.05)',
              }}
            >
              <PersonAvatar
                name={m.name}
                src={urlFotoPerfil(m.selfie_url, null)}
                size={44}
                roleCor={m.role_cor}
                roleNome={m.role_nome}
                isOwner={m.role === 'dono'}
                surfaceColor={isLight ? '#FFFFFF' : '#14120C'}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="text-sm font-bold truncate text-left hover:underline"
                    style={{ color: title }}
                  >
                    {m.name}
                  </span>
                  <RoleTag nome={m.role_nome} cor={m.role_cor} />
                </div>
                <div className="text-xs truncate" style={{ color: muted }}>
                  {m.email}
                  {m.oab_number ? ` · OAB/${m.oab_uf} ${m.oab_number}` : ''}
                </div>
              </div>
              {podeGerenciar && (
                <select
                  className="text-xs rounded-lg px-2 py-1.5 outline-none"
                  style={inputStyle}
                  value={m.role_id || ''}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => void mudarCargo(m.lawyer_id, e.target.value)}
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {rotuloPapel(r.nome)}
                    </option>
                  ))}
                </select>
              )}
              {podeGerenciar && m.lawyer_id !== meId && m.role !== 'dono' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    void removerMembro(m.lawyer_id)
                  }}
                  className="p-2 rounded-lg"
                  title="Remover"
                  style={{ color: '#ef4444' }}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          ))}
          {members.length === 0 && (
            <p className="text-sm text-center py-6" style={{ color: muted }}>
              Nenhum membro encontrado
            </p>
          )}
        </div>
      </GlassCard>

      {(podeGerenciar || isDono) && (
        <GlassCard intensity={0.25} style={{ padding: 20 }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Shield size={16} color="#D4AF37" />
              <div>
                <h3 className="font-bold text-sm" style={{ color: title }}>
                  Cargos e permissões
                </h3>
                <p className="text-xs mt-0.5" style={{ color: muted }}>
                  Defina cargos do escritório e o que cada um pode fazer.
                </p>
              </div>
            </div>
            <Link
              href="/institucional?tab=cargos"
              className="btn-gold px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap"
            >
              Abrir em Institucional
            </Link>
          </div>
        </GlassCard>
      )}

      <LargeModal
        open={Boolean(limiteUsuarios)}
        onClose={() => setLimiteUsuarios(null)}
        title={
          limiteUsuarios?.codigo === 'equipe_plano_indisponivel' ||
          limiteUsuarios?.message?.includes('Disponível a partir do plano Pequeno')
            ? 'Equipe'
            : 'Limite de usuários do plano'
        }
        isLight={isLight}
        footer={
          limiteUsuarios ? (
            <Link
              href={
                limiteUsuarios.upgradeNome === 'Pequeno'
                  ? '/checkout/plus?ciclo=mensal'
                  : '/assinatura'
              }
              className="btn-gold flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold"
              onClick={() => setLimiteUsuarios(null)}
            >
              <Zap size={13} />{' '}
              {limiteUsuarios.upgradeNome === 'Pequeno'
                ? 'Upgrade para Pequeno'
                : `Upgrade para ${limiteUsuarios.upgradeNome || 'Médio'}`}
            </Link>
          ) : null
        }
      >
        {limiteUsuarios && (
          <div className="space-y-3">
            {limiteUsuarios.planNome && (
              <p className="text-sm" style={{ color: muted }}>
                Plano atual: <strong style={{ color: title }}>{limiteUsuarios.planNome}</strong>
              </p>
            )}
            <p className="text-sm" style={{ color: muted }}>
              {limiteUsuarios.message}
            </p>
            {typeof limiteUsuarios.usados === 'number' &&
              typeof limiteUsuarios.limite === 'number' && (
                <p className="text-xs" style={{ color: muted }}>
                  Assentos: {limiteUsuarios.usados}/{limiteUsuarios.limite}
                </p>
              )}
          </div>
        )}
      </LargeModal>
    </div>
  )
}
