/**
 * Prompt caching Anthropic.
 * Preferimos TTL de 1h quando o mesmo usuário gera várias peças seguidas.
 * O SDK tipado ainda não expõe `ttl`; enviamos via cast + header beta.
 */

import type Anthropic from '@anthropic-ai/sdk'

export const CACHE_TTL_1H = '1h' as const
export const CACHE_BETA_HEADER = 'extended-cache-ttl-2025-04-11'

export type CacheControl1h = {
  type: 'ephemeral'
  ttl?: typeof CACHE_TTL_1H
}

/** Bloco de system com cache ephemeral 1h. */
export function blocoCacheavel(
  text: string,
  ttl: typeof CACHE_TTL_1H | '5m' = CACHE_TTL_1H,
): Anthropic.TextBlockParam {
  return {
    type: 'text',
    text,
    cache_control: { type: 'ephemeral', ttl } as Anthropic.TextBlockParam['cache_control'],
  }
}

export function montarSystemComCache1h(parts: {
  cacheable: string
  dynamic?: string
}): Anthropic.TextBlockParam[] {
  const blocks: Anthropic.TextBlockParam[] = [blocoCacheavel(parts.cacheable)]
  if (parts.dynamic?.trim()) {
    blocks.push({ type: 'text', text: parts.dynamic })
  }
  return blocks
}

/** Headers extras para requests com TTL estendido. */
export function headersCacheEstendido(): Record<string, string> {
  return { 'anthropic-beta': CACHE_BETA_HEADER }
}
