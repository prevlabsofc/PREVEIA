import { FAQ_PUBLICA } from '@/lib/seo/faq'
import { SEO_PAGINA_CONTRATOS_PUBLICADA } from '@/lib/seo/flags'
import {
  SITE_NAME,
  SITE_ORIGIN,
  absoluteUrl,
  llmsRoutes,
  type PublicRouteDef,
} from '@/lib/seo/site'

function descricaoRota(route: PublicRouteDef): string {
  return `- [${route.titleAbsolute}](${absoluteUrl(route.path)}): ${route.description}`
}

function secao(titulo: string, audience: PublicRouteDef['audience']): string {
  const linhas = llmsRoutes()
    .filter((r) => r.audience === audience)
    .map(descricaoRota)
  if (linhas.length === 0) return ''
  return `## ${titulo}\n\n${linhas.join('\n')}`
}

export function llmsTxtShort(): string {
  const gerais = secao('Para advogados em geral', 'geral')
  const prev = secao('Para advogados previdenciários', 'especifico')
  const extra = llmsRoutes().filter((r) =>
    r.audience === 'sobre' || r.audience === 'faq' || r.audience === 'legal' || r.audience === 'home',
  )
  const extraMd = extra.map(descricaoRota).join('\n')

  return [
    `# ${SITE_NAME}`,
    '',
    `${SITE_NAME} é uma plataforma web de inteligência artificial de apoio a advogados previdenciários.`,
    'Gera rascunhos de peças, organiza clientes e processos e oferece modelos de documentos para o advogado revisar e assinar.',
    'Não substitui o advogado e não promete resultado de processo.',
    '',
    gerais,
    '',
    prev,
    '',
    '## Sobre, FAQ e políticas',
    '',
    extraMd,
    '',
    SEO_PAGINA_CONTRATOS_PUBLICADA
      ? ''
      : 'Páginas de contrato de honorários e procuração ainda não estão publicadas para indexação.',
    '',
    `Site: ${SITE_ORIGIN}`,
  ]
    .filter((linha) => linha !== '')
    .join('\n')
}

export function llmsFullTxt(): string {
  const faq = FAQ_PUBLICA.map((item) => `### ${item.question}\n\n${item.answer}`).join('\n\n')
  return [
    llmsTxtShort(),
    '',
    '## FAQ',
    '',
    faq,
  ].join('\n')
}
