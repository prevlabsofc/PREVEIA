import { redirect } from 'next/navigation'

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function MeusDocumentosRedirect({ searchParams }: Props) {
  const sp = await searchParams
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(sp)) {
    if (v == null) continue
    q.set(k, Array.isArray(v) ? v[0]! : v)
  }
  const suffix = q.toString()
  redirect(suffix ? `/documentos?${suffix}` : '/documentos')
}