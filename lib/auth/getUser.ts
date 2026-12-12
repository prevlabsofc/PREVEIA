import { cache } from 'react'
import { createServerComponentClient } from '@/lib/supabase/server'

/**
 * Um getUser() por request em Server Components (React cache).
 * Não edita lib/supabase/server — só consome o client existente.
 */
export const getUser = cache(async () => {
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user
})

/** Alias legado — preferir getUser. */
export const getAuthUser = getUser
