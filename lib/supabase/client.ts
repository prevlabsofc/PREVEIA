"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { wrapSupabaseWithQueryCounter } from "@/lib/dev/db-query-counter";

/**
 * Singleton browser-side Supabase client.
 *
 * Um único client por aba evita múltiplas conexões Auth/Realtime
 * (crítico em compute Nano). Todos os Client Components devem usar
 * este helper em vez de `createBrowserClient` direto.
 */
let cached: SupabaseClient<Database> | null = null;

export function createClientComponentClient(): SupabaseClient<Database> {
  if (cached) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Variáveis NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY são obrigatórias."
    );
  }

  const client = createBrowserClient<Database>(url, anonKey);
  wrapSupabaseWithQueryCounter(
    client as unknown as { from: (table: string) => unknown },
  );
  cached = client;
  return cached;
}

/** Alias explícito do singleton (mesmo retorno). */
export function getBrowserSupabase(): SupabaseClient<Database> {
  return createClientComponentClient();
}
