"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Singleton browser-side Supabase client.
 *
 * Um único client por aba evita múltiplas conexões Auth/Realtime
 * (crítico em compute Nano). Todos os Client Components devem usar
 * este helper em vez de `createBrowserClient` direto.
 */
let cached: SupabaseClient | null = null;

export function createClientComponentClient(): SupabaseClient {
  if (cached) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Variáveis NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY são obrigatórias."
    );
  }

  cached = createBrowserClient(url, anonKey);
  return cached;
}

/** Alias explícito do singleton (mesmo retorno). */
export function getBrowserSupabase(): SupabaseClient {
  return createClientComponentClient();
}
