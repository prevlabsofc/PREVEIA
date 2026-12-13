/**
 * Formatadores únicos de CPF, CEP e telefone para exibição em documentos
 * (petição, contrato, procuração, prévias) e telas.
 */

import { mascaraCPF } from '@/lib/validar-form-peticao'
import { formatarCEP, mascaraCEP } from '@/lib/formatar-endereco'
import { mascaraWhatsApp } from '@/lib/mascaras-contato'

export { mascaraCPF, formatarCEP, mascaraCEP, mascaraWhatsApp }

/** Formata CPF para exibição (000.000.000-00). Se incompleto, devolve o original. */
export function formatarCpfDocumento(cpf?: string | null): string {
  if (cpf == null) return ''
  const raw = String(cpf).trim()
  if (!raw) return ''
  const d = raw.replace(/\D/g, '')
  if (d.length !== 11) return raw
  return mascaraCPF(d)
}

/** Formata CEP para exibição (00000-000). */
export function formatarCepDocumento(cep?: string | null): string {
  if (cep == null) return ''
  const raw = String(cep).trim()
  if (!raw) return ''
  return formatarCEP(raw) || raw
}

/**
 * Formata telefone/WhatsApp BR para exibição.
 * Alias de máscara de digitação — mesmo formato na ficha e nos documentos.
 */
export function formatarTelefoneDocumento(tel?: string | null): string {
  if (tel == null) return ''
  const raw = String(tel).trim()
  if (!raw) return ''
  const d = raw.replace(/\D/g, '')
  if (d.length < 10) return raw
  return mascaraWhatsApp(d)
}

/** Aplica máscara de telefone durante a digitação. */
export function mascaraTelefone(valor: string): string {
  return mascaraWhatsApp(valor)
}
