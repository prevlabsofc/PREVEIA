import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { creditarPacote } from '@/lib/planos/cota'
import { PACOTES_AVULSOS, type PacoteAvulsoId, type TipoCota } from '@/lib/planos/limites'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return Response.json({ paid: false })

  try {
    const res = await fetch(`https://api.abacatepay.com/v1/billing/${id}`, {
      headers: { Authorization: `Bearer ${process.env.ABACATEPAY_API_KEY}` },
    })
    const data = await res.json()
    const paid = data.status === 'PAID' || data.data?.status === 'PAID'
    const meta =
      (data.metadata as Record<string, unknown> | undefined) ||
      (data.data?.metadata as Record<string, unknown> | undefined) ||
      {}

    if (paid && meta.tipo === 'pacote_cota' && meta.lawyer_id && meta.pacote_id) {
      const pacoteId = String(meta.pacote_id) as PacoteAvulsoId
      const pacote = PACOTES_AVULSOS[pacoteId]
      const lawyerId = String(meta.lawyer_id)
      if (pacote) {
        const admin = tryCreateAdminClient()
        if (admin) {
          // Evita crédito duplicado: payment_ref único
          const { data: ja } = await admin
            .from('cota_pacotes')
            .select('id')
            .eq('payment_ref', id)
            .maybeSingle()
          if (!ja) {
            await creditarPacote({
              userId: lawyerId,
              tipo: (meta.cota_tipo as TipoCota) || pacote.tipo,
              quantidade: Number(meta.quantidade) || pacote.quantidade,
              pacoteId: pacote.id,
              precoCentavos: Math.round(pacote.precoBrl * 100),
              paymentRef: id,
            })
          }
        }
      }
    }

    return Response.json({ paid, status: data.status || data.data?.status })
  } catch {
    return Response.json({ paid: false })
  }
}
