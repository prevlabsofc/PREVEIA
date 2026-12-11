// REVISÃO JURÍDICA: Fernando
'use client'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { FadeUp } from '@/components/motion/Stagger'

export default function TermosPage() {
  return (
    <div className="min-h-screen py-12 px-6 w-full" style={{ background: '#050505' }}>
      <div className="w-full max-w-3xl mx-auto rounded-2xl p-6 md:p-8" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
        <FadeUp index={0}>
          <Link href="/registro" className="flex items-center gap-2 text-sm mb-8" style={{ color: '#D4AF37' }}>
            <ArrowLeft size={16}/> Voltar
          </Link>
          <h1 className="text-3xl font-black text-white mb-2">Termos de Uso</h1>
          <p className="text-gray-400 text-sm mb-8">Última atualização: 10 de dezembro de 2026</p>
        </FadeUp>

        <div className="space-y-6 text-gray-300 text-sm leading-relaxed">

          <FadeUp index={1}>
          <section>
            <h2 className="text-white font-bold text-lg mb-3">1. Aceitação dos Termos</h2>
            <p>Ao criar uma conta no Marple, você concorda com estes Termos de Uso. O Marple é uma plataforma de inteligência artificial para auxílio jurídico, desenvolvida pela Prev Labs e destinada exclusivamente a advogados regularmente inscritos na OAB.</p>
          </section>
          </FadeUp>

          <FadeUp index={2}>
          <section>
            <h2 className="text-white font-bold text-lg mb-3">2. Natureza do Serviço</h2>
            <p>O Marple é uma ferramenta de <strong className="text-white">auxílio e aceleração</strong> para profissionais do direito. As petições, pareceres e análises geradas pela plataforma são <strong className="text-white">sugestões baseadas em IA</strong> e devem ser sempre revisadas, validadas e assinadas pelo advogado responsável antes de qualquer uso profissional.</p>
            <p className="mt-3">O Marple não substitui o julgamento profissional do advogado e não se responsabiliza pelo uso indevido das peças geradas sem a devida revisão humana.</p>
          </section>
          </FadeUp>

          <FadeUp index={3}>
          <section>
            <h2 className="text-white font-bold text-lg mb-3">3. Uso Permitido</h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>Uso exclusivo por advogados inscritos na OAB</li>
              <li>Geração de peças jurídicas para revisão e uso profissional</li>
              <li>Pesquisa e consulta de jurisprudência</li>
              <li>Gestão de clientes e processos do escritório</li>
            </ul>
          </section>
          </FadeUp>

          <FadeUp index={4}>
          <section>
            <h2 className="text-white font-bold text-lg mb-3">4. Uso Proibido</h2>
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
            <h2 className="text-white font-bold text-lg mb-3">5. Planos e Pagamentos</h2>
            <p>O Marple oferece planos pagos mensais e anuais. O cancelamento pode ser feito a qualquer momento, sem multa. Não há reembolso proporcional para períodos já pagos, exceto nos casos previstos no Código de Defesa do Consumidor.</p>
          </section>
          </FadeUp>

          <FadeUp index={6}>
          <section>
            <h2 className="text-white font-bold text-lg mb-3">6. Limitação de Responsabilidade</h2>
            <p>O Marple não se responsabiliza por decisões judiciais desfavoráveis decorrentes do uso das peças geradas pela plataforma sem a devida revisão profissional.</p>
          </section>
          </FadeUp>

          {/* REVISÃO JURÍDICA: Fernando — seção de dados dos clientes do advogado */}
          <section>
            <h2 className="text-white font-bold text-lg mb-3">7. Dados dos Clientes do Advogado</h2>
            <p>
              Ao cadastrar clientes, processos e documentos na plataforma, o advogado ou escritório atua como{' '}
              <strong className="text-white">controlador</strong> dos dados pessoais de seus clientes (incluindo,
              quando aplicável, dados sensíveis de saúde), nos termos da Lei 13.709/2018 (LGPD). O Marple, por sua
              vez, atua exclusivamente como <strong className="text-white">operador</strong>, tratando esses dados
              apenas para viabilizar a prestação dos serviços contratados.
            </p>
            <p className="mt-3">O Marple se compromete a:</p>
            <ul className="list-disc pl-5 space-y-2 mt-2">
              <li>
                Tratar os dados dos clientes do advogado <strong className="text-white">somente conforme as
                instruções</strong> documentadas nestes Termos e na Política de Privacidade, nunca para finalidade
                própria ou diversa.
              </li>
              <li>
                Manter <strong className="text-white">sigilo e confidencialidade</strong> sobre os dados, impedindo
                acesso por pessoas não autorizadas.
              </li>
              <li>
                Adotar <strong className="text-white">medidas técnicas e organizacionais</strong> de segurança
                adequadas para proteger os dados contra acesso não autorizado, perda ou destruição (criptografia
                em repouso e em trânsito, controle de acesso por escritório e por usuário).
              </li>
              <li>
                <strong className="text-white">Excluir ou devolver</strong> os dados a pedido do controlador,
                conforme descrito na Política de Privacidade.
              </li>
              <li>
                Utilizar apenas os <strong className="text-white">subprocessadores listados</strong> na Política de
                Privacidade (Supabase, Vercel, Anthropic, Resend, Stripe, Abacatepay), que operam sob obrigações
                equivalentes de confidencialidade e proteção de dados.
              </li>
              <li>
                Notificar o advogado controlador, sem demora injustificada, em caso de incidente de segurança que
                possa afetar os dados dos seus clientes.
              </li>
            </ul>
            <p className="mt-3">
              O advogado, como controlador, é responsável por obter as bases legais adequadas para o tratamento dos
              dados de seus clientes e por informá-los sobre o uso da plataforma, quando exigido pela legislação
              aplicável.
            </p>
          </section>

          <section>
            <h2 className="text-white font-bold text-lg mb-3">8. Contato</h2>
            <p>Para dúvidas sobre estes termos, entre em contato: <span style={{ color: '#D4AF37' }}>suporte@marple.com.br</span></p>
            <p className="mt-2">Para questões sobre privacidade e dados: <span style={{ color: '#D4AF37' }}>privacidade@marple.com.br</span></p>
          </section>

        </div>
      </div>
    </div>
  )
}
