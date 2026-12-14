// REVISÃO JURÍDICA: Fernando — Rascunho LGPD (Prompt U)
'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { FadeUp } from '@/components/motion/Stagger'
import {
  RASCUNHO_LGPD_BANNER,
  TERMOS_VERSAO_ATUAL,
  mostrarAvisoMinutaLgpd,
} from '@/lib/lgpd/constantes'

export default function TermosPage() {
  const [isLight, setIsLight] = useState(false)
  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const mostrarMinuta = mostrarAvisoMinutaLgpd()
  const pageBg = isLight ? '#F8F8F8' : '#050505'
  const cardBg = isLight ? '#FFFFFF' : 'rgba(255,255,255,0.02)'
  const cardBorder = isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)'
  const heading = isLight ? '#1E1E1E' : '#FFFFFF'
  const body = isLight ? '#4F4F4F' : '#D1D5DB'
  const muted = isLight ? '#6B6B6B' : '#9CA3AF'
  const strong = isLight ? '#1E1E1E' : '#FFFFFF'

  return (
    <div className="min-h-screen py-12 px-6 w-full" style={{ background: pageBg }}>
      <div
        className="w-full max-w-3xl mx-auto rounded-2xl p-6 md:p-8"
        style={{ background: cardBg, border: cardBorder }}
      >
        <FadeUp index={0}>
          <Link href="/registro" className="flex items-center gap-2 text-sm mb-6" style={{ color: '#D4AF37' }}>
            <ArrowLeft size={16}/> Voltar
          </Link>
          {mostrarMinuta ? (
            <div
              className="mb-6 rounded-xl px-4 py-3 text-sm font-semibold"
              style={{
                background: 'rgba(212,175,55,0.12)',
                border: '1px solid rgba(212,175,55,0.4)',
                color: isLight ? '#8A6914' : '#F0D060',
              }}
            >
              {RASCUNHO_LGPD_BANNER}
            </div>
          ) : null}
          <h1 className="text-3xl font-black mb-2" style={{ color: heading }}>Termos de Uso</h1>
          <p className="text-sm mb-8" style={{ color: muted }}>
            Versão {TERMOS_VERSAO_ATUAL} · Última atualização: 13 de dezembro de 2026
          </p>
        </FadeUp>

        <div className="space-y-6 text-sm leading-relaxed" style={{ color: body }}>

          <FadeUp index={1}>
          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>1. Aceitação dos Termos</h2>
            <p>Ao criar uma conta no Marple, você concorda com estes Termos de Uso. O Marple é uma plataforma de inteligência artificial para auxílio jurídico, desenvolvida pela Prev Labs e destinada exclusivamente a advogados regularmente inscritos na OAB.</p>
          </section>
          </FadeUp>

          <FadeUp index={2}>
          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>2. Natureza do Serviço — ferramenta de apoio</h2>
            {/* TODO-INTEGRACAO: validar com o Fernando. */}
            <p>
              O Marple é uma ferramenta de <strong style={{ color: strong }}>apoio e aceleração</strong> para
              profissionais do direito. As petições, pareceres, cálculos automáticos, indicações de fontes e
              análises geradas pela plataforma são <strong style={{ color: strong }}>sugestões baseadas em IA</strong> e
              devem ser sempre revisadas, validadas e assinadas pelo advogado responsável antes de qualquer uso
              profissional.
            </p>
            <p className="mt-3">
              <strong style={{ color: strong }}>A responsabilidade pela peça jurídica é exclusivamente do advogado</strong> que
              a utiliza. O Marple não substitui o julgamento profissional, não garante resultado processual e não
              promete êxito em demandas judiciais ou administrativas.
            </p>
          </section>
          </FadeUp>

          <FadeUp index={3}>
          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>3. Uso Permitido</h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>Uso exclusivo por advogados inscritos na OAB</li>
              <li>Geração de peças jurídicas para revisão e uso profissional</li>
              {/* TODO-INTEGRACAO: validar com o Fernando. */}
              <li>Pesquisa e consulta de jurisprudência com indicação de fontes para o advogado conferir</li>
              <li>Cálculos automáticos e gestão de clientes e processos do escritório</li>
            </ul>
          </section>
          </FadeUp>

          <FadeUp index={4}>
          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>4. Uso Proibido</h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>Uso por pessoas não habilitadas para o exercício da advocacia</li>
              <li>Reprodução ou revenda do conteúdo gerado pela plataforma</li>
              <li>Engenharia reversa ou tentativa de acesso não autorizado</li>
              <li>Uso para fins ilegais ou antiéticos</li>
            </ul>
          </section>
          </FadeUp>

          <FadeUp index={5}>
          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>5. Planos e Pagamentos</h2>
            <p>O Marple oferece planos pagos mensais e anuais. O cancelamento pode ser feito a qualquer momento, sem multa. Não há reembolso proporcional para períodos já pagos, exceto nos casos previstos no Código de Defesa do Consumidor.</p>
          </section>
          </FadeUp>

          <FadeUp index={6}>
          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>6. Limitação de Responsabilidade</h2>
            <p>
              O Marple não se responsabiliza por decisões judiciais ou administrativas desfavoráveis decorrentes do
              uso das peças geradas sem a devida revisão profissional. Não há garantia de êxito, de ausência de erros
              ou de resultado específico.
            </p>
          </section>
          </FadeUp>

          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>7. Dados dos Clientes — Controlador e Operador (LGPD)</h2>
            <p>
              Ao cadastrar clientes, processos e documentos na plataforma, o <strong style={{ color: strong }}>escritório /
              advogado atua como CONTROLADOR</strong> dos dados pessoais de seus clientes (incluindo, quando
              aplicável, <strong style={{ color: strong }}>dados sensíveis de saúde</strong>), nos termos da Lei 13.709/2018
              (LGPD). O <strong style={{ color: strong }}>Marple atua exclusivamente como OPERADOR</strong>, tratando esses
              dados apenas para viabilizar a prestação dos serviços contratados.
            </p>
            <p className="mt-3">O Marple se compromete a:</p>
            <ul className="list-disc pl-5 space-y-2 mt-2">
              <li>
                Tratar os dados dos clientes do advogado <strong style={{ color: strong }}>somente conforme as
                instruções</strong> documentadas nestes Termos e na Política de Privacidade.
              </li>
              <li>
                {/* TODO-INTEGRACAO: validar com o Fernando. */}
                Manter <strong style={{ color: strong }}>sigilo e confidencialidade</strong> e adotar medidas técnicas e
                organizacionais adequadas (conexão protegida HTTPS, controle de acesso por escritório, links
                assinados temporários para arquivos de clientes).
              </li>
              <li>
                Processar conteúdo por IA via suboperador <strong style={{ color: strong }}>Anthropic</strong> (e demais
                listados na Política) somente pela API. O Marple não treina modelos próprios. TODO-VALIDAR a
                política de treino da Anthropic nos termos comerciais do fornecedor.
              </li>
              <li>
                Permitir retenção configurável de anexos e exclusão a pedido do controlador (incluindo a ação
                &quot;Apagar dados deste cliente&quot;).
              </li>
              <li>
                Notificar o controlador, sem demora injustificada, em caso de incidente de segurança relevante.
              </li>
            </ul>
            <p className="mt-3">
              O advogado, como controlador, é responsável por obter as bases legais adequadas para o tratamento dos
              dados de seus clientes e por informá-los sobre o uso da plataforma, quando exigido pela legislação.
            </p>
          </section>

          <section id="dpa">
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>8. Acordo de Tratamento de Dados (DPA)</h2>
            <p>
              Ao criar a conta, o escritório (controlador) instrui o Marple (operador) a tratar dados de
              clientes — inclusive dados de saúde, quando houver — só para prestar o serviço. A versão
              deste DPA é a mesma dos Termos ({TERMOS_VERSAO_ATUAL}) e fica registrada em
              termos_versao / termos_aceito_em / termos_aceito_ip. Texto completo (minuta): ver também
              docs/lgpd/dpa-minuta.md.
            </p>
            <ul className="list-disc pl-5 space-y-2 mt-2">
              <li>Finalidade: operação da plataforma (cadastro, documentos, IA, portal, comunicações essenciais).</li>
              <li>Suboperadores: lista na Política de Privacidade; alteração relevante exige nova versão e reaceite.</li>
              <li>Segurança: acesso por escritório, URLs assinadas temporárias, logs de documentos sensíveis.</li>
              <li>Assistência a direitos do titular: o controlador opera a ficha; o Marple coopera como operador.</li>
              <li>Incidentes: procedimento em docs/lgpd/incidentes.md (minuta).</li>
            </ul>
          </section>

          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>9. Contato</h2>
            <p>Para dúvidas sobre estes termos: <span style={{ color: '#D4AF37' }}>suporte@marple.com.br</span></p>
            <p className="mt-2">Privacidade e dados (encarregado): <span style={{ color: '#D4AF37' }}>privacidade@marple.com.br</span></p>
          </section>

          {mostrarMinuta ? (
            <p className="text-[11px] pt-6" style={{ color: muted }}>
              {RASCUNHO_LGPD_BANNER}. Versão {TERMOS_VERSAO_ATUAL}.
            </p>
          ) : (
            <p className="text-[11px] pt-6" style={{ color: muted }}>
              Versão {TERMOS_VERSAO_ATUAL}.
            </p>
          )}

        </div>
      </div>
    </div>
  )
}
