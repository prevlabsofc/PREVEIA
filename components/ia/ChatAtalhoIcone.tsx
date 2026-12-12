'use client'

import {
  FilePenLine,
  FileSearch,
  Copy,
  UserPlus,
  Search,
  Link2,
  ScrollText,
  Stamp,
  Scale,
  FileSpreadsheet,
  CalendarClock,
  ListTodo,
  HelpCircle,
  Users,
  Gauge,
  MessageCircle,
  type LucideIcon,
} from 'lucide-react'
import type { ChatAtalhoIcone as IconeId } from '@/lib/chat-atalhos'

const MAP: Record<IconeId, LucideIcon> = {
  'file-pen': FilePenLine,
  'file-search': FileSearch,
  copy: Copy,
  'user-plus': UserPlus,
  search: Search,
  link: Link2,
  scroll: ScrollText,
  stamp: Stamp,
  scale: Scale,
  'file-spreadsheet': FileSpreadsheet,
  'calendar-clock': CalendarClock,
  'list-todo': ListTodo,
  'help-circle': HelpCircle,
  users: Users,
  gauge: Gauge,
  'message-circle': MessageCircle,
}

type Props = {
  id: IconeId
  size?: number
  className?: string
  color?: string
}

export function ChatAtalhoIconeView({ id, size = 14, className, color = '#D4AF37' }: Props) {
  const Icon = MAP[id] || MessageCircle
  return <Icon size={size} strokeWidth={1.6} className={className} color={color} aria-hidden />
}
