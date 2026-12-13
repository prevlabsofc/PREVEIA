import type { Metadata } from 'next'
import Link from 'next/link'
import { SeoArticle } from '@/components/seo/SeoArticle'
import { metadataFromRoute } from '@/lib/seo/page-metadata'
import {
  SITE_EMAIL_PRIVACIDADE,
  SITE_EMAIL_SUPORTE,
  requirePublicRoute,
} from '@/lib/seo/site'

const route = requirePublicRoute('/sobre')

export const metadata: Metadata = metadataFromRoute(route)

export default function Page() {
  return (
    <SeoArticle path={route.path} h1="Sobre o Marple" description={route.description} faq={[]}>
      <p className="mb-6">
        O Marple (também chamado Marple IA ou Marple jurídico) é uma plataforma web de inteligência
        artificial para auxílio jurídico, operada pela Prev Labs e destinada a advogados inscritos
        na OAB. A marca responde à busca “o que é o Marple”: software de apoio, não um escritório
        de advocacia.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        O que faz
      </h2>
      <p className="mb-4">
        Apoia a redação de rascunhos de peças previdenciárias, organiza clientes, processos e
        tarefas, oferece chat de IA, modelos prontos e portal do cliente. Os Termos descrevem o
        serviço como ferramenta de apoio e aceleração: o advogado revisa, valida e assina.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        O que não faz
      </h2>
      <p className="mb-4">
        Não substitui o julgamento profissional, não promete êxito em demandas e não assume a
        responsabilidade pela peça. Não atendemos, hoje, outras áreas do direito neste produto.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Para quem
      </h2>
      <p className="mb-4">
        Advogados regularmente inscritos na OAB, em especial quem atua em advocacia previdenciária.
        O uso por quem não está habilitado ao exercício da advocacia não é permitido pelos Termos.
      </p>

      <h2 className="text-white text-2xl mt-10 mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
        Contatos
      </h2>
      <ul className="list-disc pl-5 space-y-2 mb-4">
        <li>Suporte: {SITE_EMAIL_SUPORTE}</li>
        <li>Privacidade e encarregado: {SITE_EMAIL_PRIVACIDADE}</li>
      </ul>
      <p className="mb-4">
        Documentos:{' '}
        <Link href="/termos" style={{ color: '#D4AF37' }}>
          Termos de Uso
        </Link>
        {' e '}
        <Link href="/privacidade" style={{ color: '#D4AF37' }}>
          Política de Privacidade
        </Link>
        . Dúvidas de produto:{' '}
        <Link href="/perguntas-frequentes" style={{ color: '#D4AF37' }}>
          perguntas frequentes
        </Link>
        .
      </p>
    </SeoArticle>
  )
}
