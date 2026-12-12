import { cache } from 'react'
import { createServerComponentClient } from '@/lib/supabase/server'

/** Um getUser() por request em Server Components. */
export const getAuthUser = cache(async () => {
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user
})