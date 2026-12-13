import type { JsonLdRecord } from '@/lib/seo/schemas'
import { compactJsonLd } from '@/lib/seo/schemas'

type JsonLdProps = {
  data: JsonLdRecord
}

export function JsonLd({ data }: JsonLdProps) {
  const json = JSON.stringify(compactJsonLd(data)).replace(/</g, '\\u003c')
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  )
}
