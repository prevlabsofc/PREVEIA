import { llmsTxtShort } from '@/lib/seo/llms'

export function GET(): Response {
  return new Response(llmsTxtShort(), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}
