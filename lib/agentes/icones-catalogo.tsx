'use client'

import {
  AlertCircle,
  BookOpen,
  Briefcase,
  Clock,
  FileCheck,
  FileText,
  Heart,
  Home,
  Scale,
  Shield,
  Sprout,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { IconeGrupoCatalogo } from '@/lib/agentes/catalogo'

export const ICONE_GRUPO_MAP: Record<IconeGrupoCatalogo, LucideIcon> = {
  Users,
  BookOpen,
  Scale,
  Shield,
  FileText,
  Briefcase,
  AlertCircle,
}

const ICONES_AGENTE_POR_KEY: Record<string, LucideIcon> = {
  'salario-maternidade-rural': Sprout,
  'salario-maternidade-ci': Briefcase,
  'salario-maternidade-facultativa': Home,
  'salario-maternidade-clt': FileCheck,
}

export function iconeDoAgente(key: string, nome?: string): LucideIcon {
  const exact = ICONES_AGENTE_POR_KEY[key]
  if (exact) return exact

  const blob = `${key} ${nome || ''}`.toLowerCase()
  if (blob.includes('bpc') || blob.includes('loas')) return Heart
  if (blob.includes('apos') || blob.includes('aposentadoria')) return Clock
  return Scale
}
