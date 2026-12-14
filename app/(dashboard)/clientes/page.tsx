'use client'

import { useCallback, useEffect, useState, useRef } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { usePeticaoGate } from '@/components/peticao/PeticaoGateProvider'
import { motion, AnimatePresence } from 'framer-motion'
import { TabTransition } from '@/components/motion/TabTransition'
import { FadeUp } from '@/components/motion/Stagger'
import { MOTION_STAGGER_MAX } from '@/lib/motion'
import { Users, Plus, Search, Upload, Download, Eye, FileText, Archive, X, CheckCircle2, AlertCircle, Loader2, MapPin } from 'lucide-react'
import { useEscapeKey } from '@/lib/use-escape-key'
import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import { ClientesViewSelector, useViewMode } from '@/components/clientes/ClientesViewSelector'
import {
  AvisoCpfDuplicado,
  ClientesDuplicadosBanner,
} from '@/components/clientes/ClientesDuplicadosBanner'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import { MiniTourOnMount } from '@/components/tutorial/MiniTourOnMount'
import { ScrollPills } from '@/components/layout/ScrollPills'
import ClientesTabela from '@/components/clientes/ClientesTabela'
import ClientesKanban from '@/components/clientes/ClientesKanban'
import { ListScopeSelector } from '@/components/office/ListScopeSelector'
import { OfficeBadge } from '@/components/office/OfficeBadge'
import { ClienteExemploBadge } from '@/components/feedback/ClienteExemploBadge'
import { OfficeMultiFilter } from '@/components/office/OfficeMultiFilter'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { UFS_BRASIL } from '@/lib/estados-brasil'
import { trfPorUf } from '@/lib/jurisdicao/trf'
import { juntarEnderecoLegado, mascaraCEP } from '@/lib/formatar-endereco'
import { useCepAutofill } from '@/hooks/useCepAutofill'
import {
  fetchClientsByScope,
  filtrarPorEscritoriosSelecionados,
  type ClienteComEscritorio,
} from '@/lib/clients-scope'
import { contemTodasPalavras } from '@/lib/busca-texto'
import { cpfDigitos } from '@/lib/clientes-cpf'
import { buscarClientePorCpfNoEscritorio } from '@/lib/clientes-mesclar'
import { isClienteArquivado } from '@/lib/client-archive'
import { formatarNome } from '@/lib/texto'
import { mascaraTelefone } from '@/lib/mascaras-documento'
import { showToast } from '@/lib/ui/toast'
import { avisoNomeSexoIncompativel } from '@/lib/aviso-nome-sexo'
import { flexionarAtividadeTimeline } from '@/lib/peticao-sm-rural'
import {
  mascaraDataBR,
  opcoesEstadoCivilComLegado,
  validarDataPeticao,
} from '@/lib/validar-form-peticao'
import { toDateInputValue } from '@/lib/to-date-input'
import {
  listScopeOfficeIds,
  readListScope,
  writeListScope,
  type ListScopeMode,
} from '@/lib/office-scope'
import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'
import { ClientImportModal } from '@/components/clientes/import/ClientImportModal'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

function validarCPF(cpf: string) {
  const n = cpf.replace(/\D/g, '')
  if (n.length !== 11 || /^(\d)\1+$/.test(n)) return false
  let s = 0
  for (let i = 0; i < 9; i++) s += parseInt(n[i]) * (10 - i)
  let r = (s * 10) % 11; if (r === 10 || r === 11) r = 0
  if (r !== parseInt(n[9])) return false
  s = 0
  for (let i = 0; i < 10; i++) s += parseInt(n[i]) * (11 - i)
  r = (s * 10) % 11; if (r === 10 || r === 11) r = 0
  return r === parseInt(n[10])
}

function mascaraCPF(v: string) {
  return v.replace(/\D/g, '').slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}

function cpfMascarado(cpf: string) {
  if (!cpf) return ''
  const n = cpf.replace(/\D/g, '')
  return `${n.slice(0,3)}.***.***-${n.slice(9,11)}`
}

function iniciais(nome: string) {
  const parts = nome.trim().split(' ')
  return (parts[0]?.[0] || '') + (parts[parts.length - 1]?.[0] || '')
}

const zonaColors = {
  rural: { bg: 'rgba(34,197,94,0.1)', color: '#22C55E', border: 'rgba(34,197,94,0.2)', label: 'Rural' },
  urban: { bg: 'rgba(59,130,246,0.1)', color: '#3B82F6', border: 'rgba(59,130,246,0.2)', label: 'Urbano' },
}

export default function ClientesPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { runWithPeticaoGate } = usePeticaoGate()
  const { accessible, selectedOfficeId, currentOffice } = useOfficeScope()
  const [clients, setClients] = useState<ClienteComEscritorio[]>([])
  /** Contagens reais por client_id (documents). */
  const [contagensPorCliente, setContagensPorCliente] = useState<
    Record<string, { documentos: number; peticoes: number }>
  >({})
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('Ativos')
  const [showModal, setShowModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: '', cpf: '', rg: '', birth_date: '', phone: '',
    whatsapp: '', email: '', profession: '', zone: 'rural', sexo: '',
    estado_civil: '',
    cep: '', rua: '', numero: '', bairro: '', city: '', state: '', notes: '',
    whatsapp_opt_in: false,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { loading: cepLoading, erro: cepErro } = useCepAutofill({
    cep: form.cep,
    logradouroAtual: form.rua,
    bairroAtual: form.bairro,
    onApply: (end) => {
      setForm((p) => ({
        ...p,
        cep: end.cep,
        rua: end.logradouro,
        bairro: end.bairro,
        city: end.cidade,
        state: end.uf,
      }))
    },
  })
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importing, setImporting] = useState(false)
  const [importMsg, setImportMsg] = useState('')
  const [importModalOpen, setImportModalOpen] = useState(false)
  const [viewMode, setViewMode] = useViewMode()
  const [showExportMenu, setShowExportMenu] = useState(false)
  const exportMenuRef = useRef<HTMLDivElement>(null)
  const [cpfDuplicado, setCpfDuplicado] = useState<{ id: string; name?: string | null } | null>(null)
  const [importDup, setImportDup] = useState<{ id: string; name: string } | null>(null)
  const [bannerKey, setBannerKey] = useState(0)
  const [listScope, setListScope] = useState<ListScopeMode>('current')
  const [officeFilterIds, setOfficeFilterIds] = useState<string[]>([])
  const [scopeReady, setScopeReady] = useState(false)
  const [filtroImportId, setFiltroImportId] = useState<string | null>(null)

  useEscapeKey(showModal, () => setShowModal(false))

  /** Atualização otimista usada pelas visões Tabela e Funil — e também pelo
   *  rollback quando o Supabase recusa a alteração. */
  function patchCliente(id: string, patch: Record<string, unknown>) {
    setClients(prev => prev.map(c => (c.id === id ? { ...c, ...patch } as ClienteComEscritorio : c)))
  }

  useEffect(() => {
    setListScope(readListScope())
    setScopeReady(true)
  }, [])

  useEffect(() => {
    const id = searchParams.get('importId')
    setFiltroImportId(id)
  }, [searchParams])

  function mudarListScope(mode: ListScopeMode) {
    setListScope(mode)
    writeListScope(mode)
    if (mode !== 'all') setOfficeFilterIds([])
  }

  const [isLight, setIsLight] = useState(false)
  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!showExportMenu) return
    function aoClicarFora(e: MouseEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false)
      }
    }
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === 'Escape') setShowExportMenu(false)
    }
    document.addEventListener('mousedown', aoClicarFora)
    document.addEventListener('keydown', aoTeclar)
    return () => {
      document.removeEventListener('mousedown', aoClicarFora)
      document.removeEventListener('keydown', aoTeclar)
    }
  }, [showExportMenu])


  const loadClients = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        setLoading(false)
        return
      }

      const scope = listScopeOfficeIds(listScope, selectedOfficeId, accessible)
      const officeForPerms = scope.officeIds[0] || selectedOfficeId || currentOffice?.id || null
      const perms = await carregarPermissoesUsuario(supabase, user.id, officeForPerms)
      const onlyOwn = !usuarioPode(perms, 'view_all_clients')

      const rows = await fetchClientsByScope(supabase, {
        userId: user.id,
        officeIds: scope.officeIds,
        includePersonal: scope.includePersonal,
        onlyOwn,
        accessible,
      })
      setClients(rows)

      const ids = rows.map((r) => r.id).filter(Boolean)
      const counts: Record<string, { documentos: number; peticoes: number }> = {}
      for (const id of ids) counts[id] = { documentos: 0, peticoes: 0 }
      if (ids.length > 0) {
        const { data: docs } = await supabase
          .from('documents')
          .select('id, client_id, agent_type')
          .in('client_id', ids)
        for (const d of docs || []) {
          const cid = d.client_id as string
          if (!counts[cid]) counts[cid] = { documentos: 0, peticoes: 0 }
          counts[cid].documentos += 1
          const t = String(d.agent_type || '').toLowerCase()
          const isContrato =
            t.includes('contrato') ||
            t.includes('honorario') ||
            t.startsWith('procuracao') ||
            t === 'procuracao'
          if (!isContrato) counts[cid].peticoes += 1
        }
      }
      setContagensPorCliente(counts)
    } catch (err) {
      console.error('[clientes] loadClients:', err)
      setClients([])
      setContagensPorCliente({})
    } finally {
      setLoading(false)
    }
    // Só aplica busca do topo quando a navegação foi intencional para /clientes.
    const termoBusca = localStorage.getItem('marple_search_clientes')
    if (termoBusca) {
      setSearch(termoBusca)
      localStorage.removeItem('marple_search_clientes')
      localStorage.removeItem('marple_search')
    }
  }, [accessible, currentOffice?.id, listScope, selectedOfficeId])

  useEffect(() => {
    if (!scopeReady) return
    setLoading(true)
    void loadClients()
  }, [loadClients, scopeReady])

  function validateForm() {
    const e: Record<string, string> = {}
    if (!form.name.trim()) e.name = 'Nome obrigatório'
    else if (form.name.trim().split(' ').length < 2) e.name = 'Informe nome e sobrenome'
    if (!form.cpf) e.cpf = 'CPF obrigatório'
    else if (!validarCPF(form.cpf)) e.cpf = 'CPF inválido'
    if (!form.phone.trim()) e.phone = 'Telefone obrigatório'
    if (!form.zone) e.zone = 'Zona obrigatória'
    if (!form.sexo || (form.sexo !== 'masculino' && form.sexo !== 'feminino')) {
      e.sexo = 'Informe o sexo da parte autora'
    }
    if (form.birth_date.trim()) {
      const errNasc = validarDataPeticao(form.birth_date, false)
      if (errNasc) e.birth_date = errNasc
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleSave() {
    if (!validateForm()) {
      const ordem = ['name', 'cpf', 'phone', 'zone', 'sexo']
      const e: Record<string, string> = {}
      if (!form.name.trim()) e.name = 'Nome obrigatório'
      else if (form.name.trim().split(' ').length < 2) e.name = 'Informe nome e sobrenome'
      if (!form.cpf) e.cpf = 'CPF obrigatório'
      else if (!validarCPF(form.cpf)) e.cpf = 'CPF inválido'
      if (!form.phone.trim()) e.phone = 'Telefone obrigatório'
      if (!form.zone) e.zone = 'Zona obrigatória'
      if (!form.sexo || (form.sexo !== 'masculino' && form.sexo !== 'feminino')) {
        e.sexo = 'Informe o sexo da parte autora'
      }
      if (form.birth_date.trim()) {
        const errNasc = validarDataPeticao(form.birth_date, false)
        if (errNasc) e.birth_date = errNasc
      }
      const key = ordem.find((k) => e[k]) || Object.keys(e)[0] || ''
      showToast(e[key] || 'Preencha os campos obrigatórios', 'erro')
      requestAnimationFrame(() => {
        const el =
          document.querySelector(`[data-field="${key}"]`) ||
          document.querySelector('.cliente-form-error')
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        const focusable =
          el instanceof HTMLElement && el.matches('input,select,textarea')
            ? el
            : el?.querySelector('input,select,textarea')
        if (focusable instanceof HTMLElement) focusable.focus()
      })
      return
    }
    setSaving(true)
    setCpfDuplicado(null)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setSaving(false)
      return
    }

    const cpfNorm = cpfDigitos(form.cpf)
    const { data: lawyerRow } = await supabase
      .from('lawyers')
      .select('office_id')
      .eq('id', user.id)
      .maybeSingle()
    const officeId = (lawyerRow?.office_id as string | null) ?? null

    try {
      const existente = await buscarClientePorCpfNoEscritorio(supabase, {
        cpf: cpfNorm,
        officeId,
        lawyerId: user.id,
      })
      if (existente) {
        setCpfDuplicado({ id: existente.id, name: existente.name })
        setErrors((e) => ({ ...e, cpf: 'Já existe um cliente com este CPF' }))
        setSaving(false)
        return
      }
    } catch (err) {
      console.error('[clientes] checagem CPF falhou:', err)
    }

    // Preferência: somente colunas reais de `clients`.
    const payload: Record<string, unknown> = {
      lawyer_id: user.id,
      name: form.name,
      cpf: cpfNorm,
      rg: form.rg || null,
      birth_date: form.birth_date.trim()
        ? toDateInputValue(form.birth_date) || null
        : null,
      phone: form.phone,
      whatsapp: form.whatsapp,
      email: form.email,
      profession: form.profession,
      zone: form.zone,
      sexo: form.sexo || null,
      estado_civil: form.estado_civil || null,
      cep: form.cep,
      rua: form.rua || null,
      numero: form.numero || null,
      bairro: form.bairro || null,
      address: juntarEnderecoLegado(form),
      city: form.city,
      state: form.state,
      notes: form.notes,
      status: 'active',
    }
    if (officeId) payload.office_id = officeId

    const { data: inserted, error } = await supabase
      .from('clients')
      .insert(payload)
      .select('id')
      .maybeSingle()
    if (error) {
      if (/unique|duplicate|clients_office_cpf|clients_lawyer_id_cpf/i.test(error.message)) {
        try {
          const existente = await buscarClientePorCpfNoEscritorio(supabase, {
            cpf: cpfNorm,
            officeId,
            lawyerId: user.id,
          })
          if (existente) setCpfDuplicado({ id: existente.id, name: existente.name })
        } catch { /* ignore */ }
        setErrors((e) => ({ ...e, cpf: 'Já existe um cliente com este CPF' }))
        setSaving(false)
        return
      }
      // Fallback: base sem colunas novas (rua/numero/bairro/sexo/estado_civil) ainda
      if (/rua|numero|bairro|sexo|estado_civil/i.test(error.message)) {
        const retryPayload: Record<string, unknown> = { ...payload }
        if (/rua|numero|bairro/i.test(error.message)) {
          delete retryPayload.rua
          delete retryPayload.numero
          delete retryPayload.bairro
        }
        if (/sexo/i.test(error.message)) delete retryPayload.sexo
        if (/estado_civil/i.test(error.message)) delete retryPayload.estado_civil
        const retry = await supabase.from('clients').insert(retryPayload).select('id').maybeSingle()
        if (retry.error) {
          console.error('[clientes] insert falhou:', retry.error.message)
          setSaving(false)
          return
        }
        await loadClients()
        setShowModal(false)
        setCpfDuplicado(null)
        setForm({
          name: '', cpf: '', rg: '', birth_date: '', phone: '',
          whatsapp: '', email: '', profession: '', zone: 'rural', sexo: '',
          estado_civil: '',
          cep: '', rua: '', numero: '', bairro: '', city: '', state: '', notes: '',
          whatsapp_opt_in: false,
        })
        setErrors({})
        setSaving(false)
        if (retry.data?.id) {
          if (form.whatsapp_opt_in) {
            void fetch('/api/whatsapp/opt-in', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                client_id: retry.data.id,
                origem: 'cadastro',
                telefone: form.whatsapp || form.phone,
              }),
            })
          }
          window.location.href = `/clientes/${retry.data.id}`
        }
        return
      }
      console.error('[clientes] insert falhou:', error.message)
      setSaving(false)
      return
    }

    if (inserted?.id && form.whatsapp_opt_in) {
      const { data: sess } = await supabase.auth.getSession()
      const token = sess.session?.access_token
      void fetch('/api/whatsapp/opt-in', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          client_id: inserted.id,
          origem: 'cadastro',
          telefone: form.whatsapp || form.phone,
        }),
      }).catch(() => {
        /* soft-fail */
      })
    }

    if (user) {
      const { criarNotificacoes } = await import('@/lib/notifications')
      await criarNotificacoes(supabase, {
        userIds: [user.id],
        titulo: 'Novo cliente cadastrado!',
        tipo: 'client_created' as const,
        categoria: 'sistema',
        corpo: form.name || null,
        link: inserted?.id ? `/clientes/${inserted.id}` : '/clientes',
        refId: inserted?.id ? String(inserted.id) : null,
        atorId: user.id,
        status: 'done',
        progress: 100,
      })
    }

    await loadClients()
    setShowModal(false)
    setForm({
      name: '', cpf: '', rg: '', birth_date: '', phone: '',
      whatsapp: '', email: '', profession: '', zone: 'rural', sexo: '',
      estado_civil: '',
      cep: '', rua: '', numero: '', bairro: '', city: '', state: '', notes: '',
      whatsapp_opt_in: false,
    })
    setErrors({})
    setSaving(false)
    if (inserted?.id) {
      window.location.href = `/clientes/${inserted.id}`
    }
  }

  async function handleImportCSV(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setImporting(true)
    setImportMsg('')
    setImportDup(null)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('not authenticated')
      const { data: lawyerRow } = await supabase
        .from('lawyers')
        .select('office_id')
        .eq('id', user.id)
        .maybeSingle()
      const officeId = (lawyerRow?.office_id as string | null) ?? null
      const text = await file.text()
      const lines = text.split('\n').filter(l => l.trim())
      const headers = lines[0].split(',').map(h => h.trim().toLowerCase())
      const rows = lines.slice(1)
      let count = 0
      let skippedDup = 0
      const dupLinks: { id: string; name: string; cpf: string }[] = []
      for (const row of rows) {
        const cols = row.split(',').map(c => c.trim())
        const obj: any = {}
        headers.forEach((h, i) => { obj[h] = cols[i] || '' })
        if (obj.nome && obj.cpf) {
          const cpfNorm = cpfDigitos(obj.cpf)
          const existente = await buscarClientePorCpfNoEscritorio(supabase, {
            cpf: cpfNorm,
            officeId,
            lawyerId: user.id,
          })
          if (existente) {
            skippedDup++
            if (dupLinks.length < 5) {
              dupLinks.push({
                id: existente.id,
                name: existente.name || obj.nome,
                cpf: cpfNorm,
              })
            }
            continue
          }
          const insertPayload: Record<string, unknown> = {
            lawyer_id: user.id,
            name: obj.nome || obj.name,
            cpf: cpfNorm,
            phone: obj.telefone || obj.phone || obj.whatsapp || '',
            whatsapp: obj.whatsapp || obj.telefone || obj.phone || '',
            email: obj.email || '',
            address: obj.endereco || obj.endereço || '',
            notes: obj.historico || obj.observacoes || obj.notas || '',
            status: 'active',
          }
          if (officeId) insertPayload.office_id = officeId
          const { data: novo, error: insErr } = await supabase
            .from('clients')
            .insert(insertPayload)
            .select('id')
            .maybeSingle()
          if (insErr) {
            if (/unique|duplicate/i.test(insErr.message)) {
              skippedDup++
              continue
            }
            throw insErr
          }
          if ((obj.processo || obj.numero_processo) && novo?.id) {
            await supabase.from('processos').insert({
              lawyer_id: user.id,
              numero: obj.processo || obj.numero_processo,
              tribunal:
                obj.tribunal ||
                trfPorUf(String(obj.uf || obj.estado || obj.state || '')) ||
                '',
              cliente: obj.nome,
              cliente_id: novo.id,
              obs: obj.historico || '',
            })
          }
          count++
        }
      }
      let msg = `${count} clientes importados com sucesso!`
      if (skippedDup > 0) {
        msg += ` ${skippedDup} ignorado(s): já existe cliente com este CPF.`
        if (dupLinks[0]) setImportDup({ id: dupLinks[0].id, name: dupLinks[0].name })
      }
      setImportMsg(msg)
      setBannerKey((k) => k + 1)
      await loadClients()
    } catch {
      setImportMsg('Erro ao processar o arquivo CSV.')
    } finally {
      setImporting(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  function exportarExcel() {
    const dados = clients.map(c => ({
      'Nome': c.name || '',
      'CPF': c.cpf || '',
      'Email': c.email || '',
      'Telefone': c.phone || '',
      'Endereço': c.address || '',
      'Cidade': c.city || '',
      'Estado': c.state || '',
      'CEP': c.cep || '',
      'Cadastrado em': c.created_at
        ? new Date(c.created_at).toLocaleDateString('pt-BR')
        : '',
    }))
    const ws = XLSX.utils.json_to_sheet(dados)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Clientes')
    XLSX.writeFile(wb, 'clientes-marple.xlsx')
  }

  function exportarCSV() {
    const dados = clients.map(c => ({
      'Nome': c.name || '',
      'CPF': c.cpf || '',
      'Email': c.email || '',
      'Telefone': c.phone || '',
      'Endereço': c.address || '',
      'Cidade': c.city || '',
      'Estado': c.state || '',
      'CEP': c.cep || '',
      'Cadastrado em': c.created_at
        ? new Date(c.created_at).toLocaleDateString('pt-BR')
        : '',
    }))
    const ws = XLSX.utils.json_to_sheet(dados)
    const csv = XLSX.utils.sheet_to_csv(ws)
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'clientes-marple.csv'; a.click()
    URL.revokeObjectURL(url)
  }

  function exportarTXT() {
    const linhas = clients.map((c, i) =>
      `${i + 1}. ${c.name || 'N/A'}\n   CPF: ${c.cpf || 'N/A'}\n   Email: ${c.email || 'N/A'}\n   Telefone: ${c.phone || 'N/A'}\n   Endereço: ${c.address || 'N/A'}, ${c.city || ''} - ${c.state || ''}\n   CEP: ${c.cep || 'N/A'}\n   Cadastrado: ${c.created_at ? new Date(c.created_at).toLocaleDateString('pt-BR') : 'N/A'}\n`
    )
    const texto = `CARTEIRA DE CLIENTES - MARPLE\nTotal: ${clients.length} clientes\nExportado em: ${new Date().toLocaleDateString('pt-BR')}\n${'='.repeat(50)}\n\n` + linhas.join('\n')
    const blob = new Blob([texto], { type: 'text/plain;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'clientes-marple.txt'; a.click()
    URL.revokeObjectURL(url)
  }

  async function exportarPDF() {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' })
    const margin = 50
    doc.setFont('times', 'bold')
    doc.setFontSize(16)
    doc.text('CARTEIRA DE CLIENTES - MARPLE', margin, margin)
    doc.setFontSize(10)
    doc.setFont('times', 'normal')
    doc.text(`Total: ${clients.length} clientes | Exportado em: ${new Date().toLocaleDateString('pt-BR')}`, margin, margin + 20)
    doc.setLineWidth(0.5)
    doc.line(margin, margin + 30, 545, margin + 30)
    let y = margin + 50
    clients.forEach((c, i) => {
      if (y > 750) { doc.addPage(); y = margin }
      doc.setFont('times', 'bold')
      doc.setFontSize(11)
      doc.text(`${i + 1}. ${c.name || 'N/A'}`, margin, y)
      doc.setFont('times', 'normal')
      doc.setFontSize(9)
      y += 14
      doc.text(`CPF: ${c.cpf || 'N/A'} | Email: ${c.email || 'N/A'} | Tel: ${c.phone || 'N/A'}`, margin + 10, y)
      y += 12
      doc.text(`Endereço: ${c.address || 'N/A'}, ${c.city || ''} - ${c.state || ''} | CEP: ${c.cep || 'N/A'}`, margin + 10, y)
      y += 20
    })
    doc.save('clientes-marple.pdf')
  }

  const scopeMeta = listScopeOfficeIds(listScope, selectedOfficeId, accessible)
  const showOfficeBadge = scopeMeta.isAllMode
  const showScopeSelector = accessible.length >= 1

  const filtered = filtrarPorEscritoriosSelecionados(clients, officeFilterIds).filter(c => {
    if (filtroImportId && (c as { import_id?: string | null }).import_id !== filtroImportId) {
      return false
    }
    const termo = search.trim()
    const temBusca = termo.length > 0
    const cpfDigitos = search.replace(/\D/g, '')
    const buscaPareceCpf = cpfDigitos.length >= 3 && cpfDigitos.length >= termo.replace(/\W/g, '').length * 0.7
    const matchSearch = !temBusca ||
      contemTodasPalavras([c.name], termo) ||
      (buscaPareceCpf && Boolean(c.cpf?.includes(cpfDigitos)))

    if (!matchSearch) return false

    // Com busca ativa, arquivados continuam encontráveis (exceto no filtro
    // Arquivados, que restringe só a eles). Sem busca, Ativos exclui arquivados.
    if (filter === 'Arquivados') return c.status === 'archived'
    if (filter === 'Rural') return c.zone === 'rural'
    if (filter === 'Urbano') return c.zone === 'urban'
    if (filter === 'Ativos') {
      if (temBusca) return true
      return c.status === 'active'
    }
    // Todos
    return true
  })

  const inputStyle: React.CSSProperties = {
    background: 'rgba(255,255,255,0.04)',
    border: '1px solid rgba(212,175,55,0.2)',
    borderRadius: 10,
    color: '#fff',
    width: '100%',
    height: 44,
    padding: '0 14px',
    fontSize: 13,
    outline: 'none',
  }

  void Eye; void Archive; void MapPin

  return (
    <PageContainer
      title={<PageTitle icon={Users} lead="Carteira de" accent="Clientes" />}
      subtitle="Gerencie seus segurados e acesse os históricos."
      primaryAction={
        <button
          type="button"
          data-tour="clientes-novo"
          onClick={() => setShowModal(true)}
          className="btn-gold flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold"
        >
          <Plus size={16} /> Novo Cliente
        </button>
      }
      secondaryActions={[
        {
          id: 'import',
          label: importing ? 'Importando…' : 'Importar CSV/XLSX',
          icon: <Upload size={15} />,
          disabled: importing,
          tour: 'clientes-importar',
          onClick: () => setImportModalOpen(true),
        },
      ]}
    >
      <MiniTourOnMount id="clientes" />
      {importMsg && (
        <div className="mb-3 space-y-1">
          <p className="text-xs" style={{ color: importMsg.includes('Erro') ? '#EF4444' : '#22C55E' }}>{importMsg}</p>
          {importDup && (
            <Link
              href={`/clientes/${importDup.id}`}
              className="inline-flex text-[11px] font-bold hover:underline"
              style={{ color: '#D4AF37' }}
            >
              Abrir ficha — {importDup.name}
            </Link>
          )}
        </div>
      )}
      <ClientesDuplicadosBanner
        key={bannerKey}
        isLight={isLight}
        onMerged={() => {
          void loadClients()
          setBannerKey((k) => k + 1)
        }}
      />

      {/* FILTROS + BUSCA + ESCOPO */}
      <div className="flex flex-col gap-3 mb-6">
        <ScrollPills
          aria-label="Filtro de clientes"
          isLight={isLight}
          value={filter}
          onChange={setFilter}
          items={['Todos', 'Ativos', 'Arquivados', 'Rural', 'Urbano'].map((f) => ({
            id: f,
            label: f,
          }))}
        />
        <div className="flex items-center gap-3 flex-wrap">
          <ListScopeSelector
            value={listScope}
            onChange={mudarListScope}
            isLight={isLight}
            visible={showScopeSelector}
          />
          {showOfficeBadge && (
            <OfficeMultiFilter
              accessible={accessible}
              selectedIds={officeFilterIds}
              onChange={setOfficeFilterIds}
              includePersonal
              isLight={isLight}
            />
          )}
          <div className="flex-1 min-w-48 relative">
            <Search size={15} color="#555" className="absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Buscar nome ou CPF"
              className="w-full h-9 pl-9 pr-4 rounded-xl text-sm outline-none"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#fff' }} spellCheck={true} />
          </div>
          <ClientesViewSelector mode={viewMode} onChange={setViewMode} isLight={isLight} />
        </div>
      </div>

        {clients.length > 0 && (
          <div className="mb-4 p-4 rounded-2xl flex items-center gap-3 flex-wrap" style={{ background: 'rgba(212,175,55,0.05)', border: '1px solid rgba(212,175,55,0.15)' }}>
            <div className="flex items-center gap-2 flex-shrink-0">
              <Download size={16} color="#D4AF37"/>
              <span className="text-sm font-medium" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
                Exportar {clients.length}{' '}
                {clients.length === 1 ? 'cliente' : 'clientes'}:
              </span>
            </div>
            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                onClick={() => setShowExportMenu(v => !v)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all hover:scale-105"
                style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37', border: '1px solid rgba(212,175,55,0.3)' }}
              >
                Exportar ▾
              </button>
              {showExportMenu && (
                <div
                  className="absolute left-0 top-full mt-2 rounded-xl p-1.5 flex flex-col gap-1 z-20"
                  style={{
                    minWidth: 160,
                    background: isLight ? '#FFFFFF' : '#141410',
                    border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.2)',
                    boxShadow: isLight ? '0 10px 30px rgba(0,0,0,0.10)' : '0 12px 40px rgba(0,0,0,0.6)',
                  }}
                >
                  <button onClick={() => { exportarPDF(); setShowExportMenu(false) }} className="px-3 py-1.5 rounded-lg text-xs font-bold text-left transition-all hover:scale-105" style={{ background: 'rgba(239,68,68,0.15)', color: '#EF4444', border: '1px solid rgba(239,68,68,0.3)' }}>
                    📄 PDF
                  </button>
                  <button onClick={() => { exportarExcel(); setShowExportMenu(false) }} className="px-3 py-1.5 rounded-lg text-xs font-bold text-left transition-all hover:scale-105" style={{ background: 'rgba(34,197,94,0.15)', color: '#22C55E', border: '1px solid rgba(34,197,94,0.3)' }}>
                    📊 Excel
                  </button>
                  <button onClick={() => { exportarCSV(); setShowExportMenu(false) }} className="px-3 py-1.5 rounded-lg text-xs font-bold text-left transition-all hover:scale-105" style={{ background: 'rgba(59,130,246,0.15)', color: '#3B82F6', border: '1px solid rgba(59,130,246,0.3)' }}>
                    📋 CSV
                  </button>
                  <button onClick={() => { exportarTXT(); setShowExportMenu(false) }} className="px-3 py-1.5 rounded-lg text-xs font-bold text-left transition-all hover:scale-105" style={{ background: 'rgba(168,85,247,0.15)', color: '#A855F7', border: '1px solid rgba(168,85,247,0.3)' }}>
                    📝 Texto
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

      {/* GRID DE CARDS */}
      <div data-tour="clientes-lista">
      <TabTransition tabKey={viewMode}>
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 size={32} color="#D4AF37" className="animate-spin" />
        </div>
      ) : viewMode === 'tabela' ? (
        <ClientesTabela
          clients={filtered}
          onPatch={patchCliente}
          isLight={isLight}
          busca={search}
          onNovoCliente={() => setShowModal(true)}
        />
      ) : viewMode === 'kanban' ? (
        <ClientesKanban
          clients={filtered}
          onPatch={patchCliente}
          isLight={isLight}
          busca={search}
          onNovoCliente={() => setShowModal(true)}
        />
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <Users size={48} color="#2A2A2A" className="mx-auto mb-4" />
          <p className="font-bold mb-2" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>Nenhum cliente encontrado</p>
          <p style={{ color: '#555', fontSize: 13 }}>
            {search ? 'Tente outro termo de busca.' : 'Use Novo Cliente no topo para cadastrar o primeiro.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))' }}>
          {filtered.map((client, i) => {
            const zona = zonaColors[client.zone as keyof typeof zonaColors] || zonaColors.rural
            return (
              <FadeUp
                key={client.id}
                index={i}
                className="p-5 rounded-2xl group transition-all hover:border-yellow-500/30"
                style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.07)' }}
              >
                <div className="flex items-start gap-3 mb-4">
                  <Link href={`/clientes/${client.id}`} className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="relative flex-shrink-0">
                      <div className="w-12 h-12 rounded-full flex items-center justify-center font-black text-base"
                        style={{ background: '#D4AF37', color: '#000' }}>
                        {iniciais(client.name).toUpperCase()}
                      </div>
                      <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-500 border-2"
                        style={{ borderColor: '#111' }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className="font-bold text-sm leading-snug line-clamp-2 break-words hover:underline"
                        style={{ color: isLight ? '#1E1E1E' : '#fff' }}
                        title={formatarNome(client.name) || client.name}
                      >
                        {formatarNome(client.name) || client.name}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1">
                        <span
                          className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                          style={{ background: zona.bg, color: zona.color, border: `1px solid ${zona.border}` }}
                        >
                          {zona.label}
                        </span>
                        {isClienteArquivado(client) && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold" style={{ background: 'rgba(136,136,136,0.18)', color: '#888' }}>
                            Arquivado
                          </span>
                        )}
                        {showOfficeBadge && (
                          <OfficeBadge
                            label={client.office_label}
                            isPersonal={client.is_personal}
                            isLight={isLight}
                            compact
                          />
                        )}
                        <ClienteExemploBadge
                          clientId={String(client.id)}
                          isExemplo={
                            Boolean((client as { is_exemplo?: boolean }).is_exemplo) ||
                            /maria exemplo.*fictíc/i.test(String(client.name || ''))
                          }
                          isLight={isLight}
                          podeApagar={false}
                        />
                      </div>
                      <div className="text-xs mt-0.5" style={{ color: '#555' }}>
                        CPF {cpfMascarado(client.cpf)}
                      </div>
                    </div>
                  </Link>
                </div>

                {/* Stats — contagens via documents.client_id */}
                <div className="grid grid-cols-3 gap-2 mb-4">
                  {[
                    {
                      label: 'Documentos',
                      value: String(contagensPorCliente[client.id]?.documentos ?? 0),
                    },
                    {
                      label: 'Petições',
                      value: String(contagensPorCliente[client.id]?.peticoes ?? 0),
                    },
                    {
                      label: 'Último acesso',
                      value: '—',
                    },
                  ].map(({ label, value }) => (
                    <div key={label} className="text-center">
                      <div className="text-sm font-bold" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>{value}</div>
                      <div className="text-[10px]" style={{ color: '#555' }}>{label}</div>
                    </div>
                  ))}
                </div>

                {/* Ações */}
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const href = `/agentes?clienteId=${encodeURIComponent(client.id)}&clienteNome=${encodeURIComponent(client.name || '')}&clienteCPF=${encodeURIComponent(client.cpf || '')}`
                      void runWithPeticaoGate(() => {
                        router.push(href)
                      })
                    }}
                    className="btn-gold w-full py-2 rounded-xl text-xs font-bold text-center flex items-center justify-center gap-1.5"
                  >
                    <FileText size={13} aria-hidden />
                    Gerar petição
                  </button>
                  <Link
                    href={`/clientes/${client.id}`}
                    className="w-full py-2 rounded-xl text-xs font-bold transition-all hover:opacity-80 text-center block"
                    style={{ border: '1px solid rgba(212,175,55,0.25)', color: '#D4AF37', background: 'rgba(212,175,55,0.05)' }}
                  >
                    Ver ficha →
                  </Link>
                </div>
              </FadeUp>
            )
          })}

          {/* Card de adicionar */}
          <FadeUp
            index={Math.min(filtered.length, MOTION_STAGGER_MAX - 1)}
            onClick={() => setShowModal(true)}
            className="p-5 rounded-2xl cursor-pointer transition-all hover:border-yellow-500/30 flex flex-col items-center justify-center gap-3"
            style={{ border: '1px dashed rgba(212,175,55,0.2)', background: 'rgba(212,175,55,0.02)', minHeight: 200 }}
          >
            <div className="w-14 h-14 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(212,175,55,0.1)', border: '1px solid rgba(212,175,55,0.2)' }}>
              <Plus size={24} color="#D4AF37" />
            </div>
            <div className="text-center">
              <div className="text-sm font-bold" style={{ color: '#D4AF37' }}>Adicionar novo cliente</div>
              <div className="text-xs mt-1" style={{ color: '#555' }}>Cadastre um novo segurado</div>
            </div>
          </FadeUp>
        </div>
      )}
      </TabTransition>
      </div>

      {/* Contador */}
      <div className="mt-6 text-xs" style={{ color: '#555' }}>
        Mostrando {filtered.length} de {clients.length} clientes
      </div>

      {/* MODAL NOVO CLIENTE */}
      <AnimatePresence>
        {showModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="marple-modal-overlay"
            data-modal-open="true"
            style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)' }}>
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="marple-modal-shell w-full max-w-xl overflow-y-auto rounded-2xl"
              style={{ background: '#0A0800', border: '1px solid rgba(212,175,55,0.2)',
                       boxShadow: '0 0 60px rgba(180,120,10,0.12)', maxHeight: 'min(90vh, calc(100dvh - 24px - env(safe-area-inset-bottom, 0px)))' }}>

              <div className="flex items-center justify-between p-6 border-b"
                style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
                <div>
                  <h2 className="font-bold" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>Novo Cliente</h2>
                  <p className="text-xs mt-0.5" style={{ color: '#666' }}>
                    Preencha os dados do segurado
                  </p>
                </div>
                <button onClick={() => setShowModal(false)}
                  className="text-gray-600 hover:text-white transition-colors">
                  <X size={20} />
                </button>
              </div>

              <div className="p-6 space-y-4">

                {/* Nome */}
                <div>
                  <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                    style={{ color: 'rgba(212,175,55,0.7)' }}>NOME COMPLETO*</label>
                  <input
                    type="text"
                    data-field="name"
                    value={form.name}
                    placeholder="Maria da Silva"
                    style={{ ...inputStyle, borderColor: errors.name ? '#EF4444' : 'rgba(212,175,55,0.2)' }}
                    onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                    spellCheck={true}
                  />
                  {errors.name && (
                    <p className="cliente-form-error text-xs mt-1 flex items-center gap-1" style={{ color: '#EF4444' }}>
                      <AlertCircle size={11} /> {errors.name}
                    </p>
                  )}
                </div>

                {/* CPF + RG */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>CPF*</label>
                    <input
                      type="text"
                      data-field="cpf"
                      value={form.cpf}
                      placeholder="000.000.000-00"
                      maxLength={14}
                      style={{ ...inputStyle, borderColor: errors.cpf || cpfDuplicado ? '#EF4444' : 'rgba(212,175,55,0.2)' }}
                      onChange={e => {
                        setCpfDuplicado(null)
                        setForm(p => ({ ...p, cpf: mascaraCPF(e.target.value) }))
                      }}
                    />
                    {errors.cpf && (
                      <p className="cliente-form-error text-xs mt-1 flex items-center gap-1" style={{ color: '#EF4444' }}>
                        <AlertCircle size={11} /> {errors.cpf}
                      </p>
                    )}
                    {cpfDuplicado && (
                      <div className="mt-2">
                        <AvisoCpfDuplicado
                          clienteId={cpfDuplicado.id}
                          clienteNome={cpfDuplicado.name}
                          isLight={isLight}
                          onDismiss={() => setCpfDuplicado(null)}
                        />
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>RG</label>
                    <input type="text" value={form.rg} placeholder="Número do RG"
                      style={inputStyle}
                      onChange={e => setForm(p => ({ ...p, rg: e.target.value }))} spellCheck={true} />
                  </div>
                </div>

                {/* Nascimento + Sexo */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>DATA DE NASCIMENTO</label>
                    <input
                      type="text"
                      data-field="birth_date"
                      inputMode="numeric"
                      placeholder="DD/MM/AAAA"
                      maxLength={10}
                      value={form.birth_date}
                      style={{
                        ...inputStyle,
                        borderColor: errors.birth_date ? '#EF4444' : 'rgba(212,175,55,0.2)',
                      }}
                      onChange={e => {
                        setForm(p => ({ ...p, birth_date: mascaraDataBR(e.target.value) }))
                        if (errors.birth_date) {
                          setErrors(prev => {
                            const next = { ...prev }
                            delete next.birth_date
                            return next
                          })
                        }
                      }}
                      onBlur={() => {
                        if (!form.birth_date.trim()) return
                        const errNasc = validarDataPeticao(form.birth_date, false)
                        if (errNasc) setErrors(prev => ({ ...prev, birth_date: errNasc }))
                      }}
                    />
                    {errors.birth_date && (
                      <p className="cliente-form-error text-xs mt-1 flex items-center gap-1" style={{ color: '#EF4444' }}>
                        <AlertCircle size={11} /> {errors.birth_date}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>SEXO DA PARTE AUTORA*</label>
                    <select
                      value={form.sexo}
                      onChange={e => {
                        const sexo = e.target.value
                        setForm(p => ({
                          ...p,
                          sexo,
                          profession: flexionarAtividadeTimeline(p.profession, sexo),
                        }))
                      }}
                      style={{
                        ...inputStyle,
                        cursor: 'pointer',
                        borderColor: errors.sexo ? '#EF4444' : 'rgba(212,175,55,0.2)',
                      }}
                    >
                      <option value="" style={{ background: '#111' }}>Selecione</option>
                      <option value="masculino" style={{ background: '#111' }}>Masculino</option>
                      <option value="feminino" style={{ background: '#111' }}>Feminino</option>
                    </select>
                    {errors.sexo && (
                      <p className="text-xs mt-1 flex items-center gap-1" style={{ color: '#EF4444' }}>
                        <AlertCircle size={11} /> {errors.sexo}
                      </p>
                    )}
                    {!errors.sexo && (() => {
                      const avisoSexo = avisoNomeSexoIncompativel(form.name, form.sexo)
                      return avisoSexo ? (
                        <p className="text-xs mt-1 flex items-center gap-1" style={{ color: '#D4AF37' }}>
                          <AlertCircle size={11} /> {avisoSexo}
                        </p>
                      ) : null
                    })()}
                  </div>
                </div>

                {/* Estado civil + Profissão */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>ESTADO CIVIL</label>
                    <select
                      value={form.estado_civil}
                      onChange={e => setForm(p => ({ ...p, estado_civil: e.target.value }))}
                      style={{ ...inputStyle, cursor: 'pointer' }}
                    >
                      <option value="" style={{ background: '#111' }}>Selecionar...</option>
                      {opcoesEstadoCivilComLegado(form.estado_civil).map((opt) => (
                        <option key={opt} value={opt} style={{ background: '#111' }}>{opt}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>PROFISSÃO</label>
                    <input type="text" value={form.profession} placeholder="Agricultor(a)"
                      style={inputStyle}
                      onChange={e => setForm(p => ({ ...p, profession: e.target.value }))} spellCheck={true} />
                  </div>
                </div>

                {/* Telefone + WhatsApp */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>TELEFONE*</label>
                    <input
                      type="text"
                      data-field="phone"
                      value={form.phone}
                      placeholder="(99) 9 9999-9999"
                      style={{ ...inputStyle, borderColor: errors.phone ? '#EF4444' : 'rgba(212,175,55,0.2)' }}
                      onChange={e => setForm(p => ({ ...p, phone: mascaraTelefone(e.target.value) }))}
                      inputMode="tel"
                    />
                    {errors.phone ? (
                      <p className="cliente-form-error text-[11px] mt-1" style={{ color: '#EF4444' }}>{errors.phone}</p>
                    ) : null}
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>WHATSAPP</label>
                    <input
                      type="text"
                      value={form.whatsapp}
                      placeholder="(99) 9 9999-9999"
                      style={inputStyle}
                      onChange={e => setForm(p => ({ ...p, whatsapp: mascaraTelefone(e.target.value) }))}
                      inputMode="tel"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.whatsapp_opt_in}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, whatsapp_opt_in: e.target.checked }))
                    }
                    className="mt-0.5"
                  />
                  <span className="text-[11px] leading-relaxed" style={{ color: '#888' }}>
                    Cliente autorizou receber WhatsApp sobre o caso (opt-in LGPD com data).
                  </span>
                </label>

                {/* Email + Zona */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>EMAIL</label>
                    <input type="email" value={form.email} placeholder="email@exemplo.com"
                      style={inputStyle}
                      onChange={e => setForm(p => ({ ...p, email: e.target.value }))} />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>ZONA*</label>
                    <select value={form.zone} onChange={e => setForm(p => ({ ...p, zone: e.target.value }))}
                      style={{ ...inputStyle, cursor: 'pointer' }}>
                      <option value="rural" style={{ background: '#111' }}>🌾 Rural</option>
                      <option value="urban" style={{ background: '#111' }}>🏢 Urbano</option>
                    </select>
                  </div>
                </div>

                {/* CEP */}
                <div>
                  <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                    style={{ color: 'rgba(212,175,55,0.7)' }}>CEP</label>
                  <div className="relative">
                    <input type="text" value={form.cep} placeholder="00000-000" maxLength={9}
                      style={inputStyle}
                      onChange={e => {
                        const v = mascaraCEP(e.target.value)
                        setForm(p => ({ ...p, cep: v }))
                      }}
                      aria-busy={cepLoading}
                      spellCheck={true} />
                    {cepLoading && (
                      <Loader2 size={14} color="#D4AF37"
                        className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin" />
                    )}
                    {!cepLoading && !cepErro && form.city && (
                      <CheckCircle2 size={14} color="#22C55E"
                        className="absolute right-3 top-1/2 -translate-y-1/2" />
                    )}
                  </div>
                  {cepErro ? (
                    <p className="text-[10px] mt-1" style={{ color: '#888' }}>{cepErro}</p>
                  ) : null}
                </div>

                {/* Rua + Número */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>RUA</label>
                    <input type="text" value={form.rua} placeholder="Rua, avenida, estrada..."
                      style={inputStyle}
                      onChange={e => setForm(p => ({ ...p, rua: e.target.value }))} spellCheck={true} />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>NÚMERO</label>
                    <input type="text" value={form.numero} placeholder="Nº ou S/N"
                      style={inputStyle}
                      onChange={e => setForm(p => ({ ...p, numero: e.target.value }))} spellCheck={true} />
                  </div>
                </div>

                {/* Bairro */}
                <div>
                  <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                    style={{ color: 'rgba(212,175,55,0.7)' }}>BAIRRO</label>
                  <input type="text" value={form.bairro} placeholder="Bairro"
                    style={inputStyle}
                    onChange={e => setForm(p => ({ ...p, bairro: e.target.value }))} spellCheck={true} />
                </div>

                {/* Cidade + Estado */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>CIDADE</label>
                    <input type="text" value={form.city} placeholder="Cidade"
                      style={inputStyle}
                      onChange={e => setForm(p => ({ ...p, city: e.target.value }))} spellCheck={true} />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                      style={{ color: 'rgba(212,175,55,0.7)' }}>UF</label>
                    <select value={form.state} onChange={e => setForm(p => ({ ...p, state: e.target.value }))}
                      style={{ ...inputStyle, cursor: 'pointer' }}>
                      <option value="" style={{ background: '#111' }}>—</option>
                      {UFS_BRASIL.map(uf => (
                        <option key={uf} value={uf} style={{ background: '#111' }}>{uf}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Observações */}
                <div>
                  <label className="block text-[10px] font-bold tracking-widest mb-1.5"
                    style={{ color: 'rgba(212,175,55,0.7)' }}>OBSERVAÇÕES</label>
                  <textarea value={form.notes} placeholder="Informações relevantes sobre o caso..."
                    style={{ ...inputStyle, height: 80, resize: 'none' as const, paddingTop: 12 }}
                    onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} spellCheck={true} />
                </div>

                {/* Botões */}
                <div className="flex gap-3 pt-2">
                  <button onClick={() => setShowModal(false)}
                    className="flex-1 h-11 rounded-xl text-sm font-medium transition-all hover:bg-white/5"
                    style={{ border: '1px solid rgba(255,255,255,0.1)', color: '#888' }}>
                    Cancelar
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="btn-gold flex-1 h-11 rounded-xl text-sm font-bold flex items-center justify-center gap-2"
                  >
                    {saving
                      ? <><Loader2 size={15} className="animate-spin" /> Salvando...</>
                      : '✓ Salvar Cliente'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ClientImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        officeId={selectedOfficeId || currentOffice?.id || null}
        isLight={isLight}
        source="csv"
        onDone={(resultado) => {
          setImportMsg(resultado.mensagem)
          setImportModalOpen(false)
          setFiltroImportId(resultado.importId)
          router.replace(`/clientes?importId=${resultado.importId}`)
          void loadClients()
        }}
      />
    </PageContainer>
  )
}
