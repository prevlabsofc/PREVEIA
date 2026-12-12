type GenericFunction = {
  Args: Record<string, unknown> | never
  Returns: unknown
  SetofOptions?: {
    isSetofReturn?: boolean | undefined
    isOneToOne?: boolean | undefined
    isNotNullable?: boolean | undefined
    to: string
    from: string
  }
}

import type { Database } from '../lib/supabase/database.types'

type F = Database['public']['Functions']
type Empty = { [_ in never]: never }
type Same = F extends Empty ? (Empty extends F ? true : false) : false
const _same: Same = true

type CF = F extends Record<string, GenericFunction> ? true : false
type CE = Empty extends Record<string, GenericFunction> ? true : false
const _f: CF = true
const _e: CE = true

// Try alternate empty forms
type Alt1 = Record<string, never>
type CA1 = Alt1 extends Record<string, GenericFunction> ? true : false
const _a1: CA1 = true

type FixedDb = Omit<Database['public'], 'Functions'> & {
  Functions: Record<string, never>
}
type GenericSchema = {
  Tables: Record<string, { Row: Record<string, unknown>; Insert: Record<string, unknown>; Update: Record<string, unknown>; Relationships: unknown[] }>
  Views: Record<string, unknown>
  Functions: Record<string, GenericFunction>
}
type CheckFixed = FixedDb extends GenericSchema ? true : false
const _fixed: CheckFixed = true

export {}
