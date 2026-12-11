// REVISÃO JURÍDICA: Fernando
'use client'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { FadeUp } from '@/components/motion/Stagger'

export default function PrivacidadePage() {
  return (
    <div className="min-h-screen py-12 px-6 w-full" style={{ background: '#050505' }}>
      <div className="w-full max-w-3xl mx-auto rounded-2xl p-6 md:p-8" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
        <FadeUp index={0}>
          <Link href="/registro" className="flex items-center gap-2 text-sm mb-8" style={{ color: '#D4AF37' }}>
            <ArrowLeft size={16}/> Voltar
          </Link>
          <h1 className="text-3xl font-black text-white mb-2">Política de Privacidade</h1>
          <p className="text-gray-400 text-sm mb-8">Última atualização: 10 de dezembro de 2026</p>
        </FadeUp>

        <div className="space-y-6 text-gray-300 text-sm leading-relaxed">

          {/* 1. Quem Somos */}
          <FadeUp index={1}>
            <section>
              <h2 className="text-white font-bold text-lg mb-3">1. Quem Somos</h2>
              <p>
                O <strong className="text-white">Marple</strong> é uma plataforma de inteligência artificial para auxílio
                jurídico, desenvolvida e operada pela <strong className="text-white">Prev Labs</strong>. Destinada
                exclusivamente a advogados regularmente inscritos na OAB, a plataforma permite a geração de peças
                jurídicas, gestão de clientes e demais funcionalidades descritas nesta Política.
              </p>
              <p className="mt-3">
                <strong className="text-white">Encarregado de Proteção de Dados (DPO):</strong>{' '}
                <span style={{ color: '#D4AF37' }}>privacidade@marple.com.br</span>
              </p>
            </section>
          </FadeUp>

          {/* 2. Dados Coletados */}
          <FadeUp index={2}>
          <section>
            <h2 className="text-white font-bold text-lg mb-3">2. Dados Coletados</h2>
            <p>Coletamos apenas os dados necessários para o funcionamento da plataforma:</p>
            <ul className="list-disc pl-5 space-y-2 mt-3">
              <li>
                <strong className="text-white">Dados de cadastro:</strong> nome, e-mail, CPF, número OAB, UF e demais
                informações profissionais fornecidas no registro.
              </li>
              <li>
                <strong className="text-white">Dados de uso:</strong> petições e documentos gerados, clientes
                cadastrados, histórico de conversas com a IA, configurações de escritório.
              </li>
              <li>
                <strong className="text-white">Dados de pagamento:</strong> processados exclusivamente pelo Stripe e
                pelo Abacatepay — não armazenamos dados de cartão de crédito em nossos servidores.
              </li>
              <li>
                <strong className="text-white">Dados de acesso:</strong> endereço IP, tipo de navegador e logs de
                autenticação, coletados pelo Supabase Auth para fins de segurança.
              </li>
            </ul>
          </section>
          </FadeUp>

          {/* 3. Finalidades e Bases Legais */}
          <FadeUp index={3}>
          <section>
            <h2 className="text-white font-bold text-lg mb-3">3. Finalidades e Bases Legais (LGPD)</h2>
            <p>Tratamos seus dados com as seguintes finalidades e bases legais previstas na Lei 13.709/2018 (LGPD):</p>
            <ul className="list-disc pl-5 space-y-2 mt-3">
              <li>
                <strong className="text-white">Prestação do serviço contratado</strong> — execução de contrato
                (art. 7º, V): criação e manutenção da conta, geração de documentos jurídicos, gestão de clientes e
                demais funcionalidades da plataforma.
              </li>
              <li>
                <strong className="text-white">Comunicações sobre a plataforma</strong> — execução de contrato
                (art. 7º, V): avisos técnicos, atualizações de segurança, confirmações de pagamento e suporte.
              </li>
              <li>
                <strong className="text-white">E-mails de engajamento e novidades</strong> — legítimo interesse
                (art. 7º, IX): envio de conteúdos jurídicos, funcionalidades novas e dicas de uso. Você pode
                se descadastrar a qualquer momento (veja a seção 5).
              </li>
              <li>
                <strong className="text-white">Cumprimento de obrigações legais</strong> — obrigação legal
                (art. 7º, II): guarda de registros exigida por legislação aplicável.
              </li>
            </ul>
          </section>
          </FadeUp>

          {/* 4. E-mails Automáticos */}
          <section>
            <h2 className="text-white font-bold text-lg mb-3">4. E-mails Automáticos e Como se Descadastrar</h2>
            <p>
              Enviamos dois tipos de e-mail: (a) <strong className="text-white">transacionais</strong> — confirmações,
              alertas de segurança e avisos de pagamento — que são essenciais ao serviço e não podem ser
              desativados enquanto a conta estiver ativa; (b) <strong className="text-white">informativos e de
              engajamento</strong> — newsletter, novidades da plataforma e conteúdo jurídico — dos quais você pode
              se descadastrar a qualquer momento.
            </p>
            <p className="mt-3">
              Para se descadastrar dos e-mails informativos: clique no link "Cancelar inscrição" presente no rodapé
              de qualquer e-mail recebido, acesse <strong className="text-white">Configurações → Notificações</strong>{' '}
              dentro da plataforma, ou envie um e-mail para{' '}
              <span style={{ color: '#D4AF37' }}>privacidade@marple.com.br</span>.
            </p>
          </section>

          {/* 5. Cookies e Armazenamento Local */}
          <section>
            <h2 className="text-white font-bold text-lg mb-3">5. Cookies e Armazenamento Local</h2>
            <p>
              Utilizamos apenas <strong className="text-white">cookies e dados de armazenamento estritamente
              necessários</strong> ao funcionamento da plataforma. Não utilizamos cookies de análise, rastreamento,
              publicidade ou marketing de terceiros. Por isso, não exibimos banner de consentimento de cookies.
            </p>
            <p className="mt-3">
              A tabela abaixo detalha todos os itens utilizados:
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(212,175,55,0.3)' }}>
                    <th className="text-left py-2 pr-3 font-bold text-white">Nome / Chave</th>
                    <th className="text-left py-2 pr-3 font-bold text-white">Tipo</th>
                    <th className="text-left py-2 pr-3 font-bold text-white">Finalidade</th>
                    <th className="text-left py-2 font-bold text-white">Categoria</th>
                  </tr>
                </thead>
                <tbody className="space-y-1">
                  {[
                    {
                      nome: 'sb-<ref>-auth-token',
                      tipo: 'Cookie',
                      finalidade: 'Sessão de autenticação (JWT) — Supabase Auth',
                      categoria: 'Necessário',
                    },
                    {
                      nome: 'marple_panel',
                      tipo: 'Cookie (TTL 120s)',
                      finalidade: 'Preferência de painel super admin',
                      categoria: 'Necessário',
                    },
                    {
                      nome: 'theme',
                      tipo: 'localStorage',
                      finalidade: 'Preferência de tema claro/escuro',
                      categoria: 'Necessário',
                    },
                    {
                      nome: 'marple_current_office_id',
                      tipo: 'localStorage',
                      finalidade: 'Escritório/filial selecionado',
                      categoria: 'Necessário',
                    },
                    {
                      nome: 'marple_search',
                      tipo: 'localStorage (efêmero)',
                      finalidade: 'Transferência de termo de busca entre páginas',
                      categoria: 'Necessário',
                    },
                    {
                      nome: 'marple:ia:pastas',
                      tipo: 'localStorage',
                      finalidade: 'Pastas do histórico de IA',
                      categoria: 'Necessário',
                    },
                    {
                      nome: 'marple_clientes_view',
                      tipo: 'localStorage',
                      finalidade: 'Modo de visualização de clientes (lista/kanban)',
                      categoria: 'Necessário',
                    },
                    {
                      nome: 'marple:peticao-rascunho:*',
                      tipo: 'localStorage',
                      finalidade: 'Rascunho local de petição (evita perda de dados)',
                      categoria: 'Necessário',
                    },
                    {
                      nome: 'marple:form-rascunho:*',
                      tipo: 'localStorage',
                      finalidade: 'Rascunho de formulário de agente',
                      categoria: 'Necessário',
                    },
                    {
                      nome: 'marple_peticao_ativa / marple_peticao_fila',
                      tipo: 'sessionStorage',
                      finalidade: 'Comunicação entre páginas no fluxo de petição',
                      categoria: 'Necessário',
                    },
                    {
                      nome: 'marple_extracao_peticao / marple_extracao_newsletter',
                      tipo: 'sessionStorage',
                      finalidade: 'Contexto de PDF extraído para preenchimento de formulário',
                      categoria: 'Necessário',
                    },
                  ].map((item, i) => (
                    <tr
                      key={i}
                      style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}
                    >
                      <td className="py-2 pr-3 font-mono" style={{ color: '#D4AF37' }}>{item.nome}</td>
                      <td className="py-2 pr-3">{item.tipo}</td>
                      <td className="py-2 pr-3">{item.finalidade}</td>
                      <td className="py-2">
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                          style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37' }}
                        >
                          {item.categoria}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 6. Fornecedores e Operadores */}
          <section>
            <h2 className="text-white font-bold text-lg mb-3">6. Fornecedores e Transferência Internacional</h2>
            <p>
              Para prestar o serviço, compartilhamos dados com os seguintes operadores, todos sob acordos de
              confidencialidade e, quando aplicável, cláusulas de proteção de dados compatíveis com a LGPD:
            </p>
            <ul className="list-disc pl-5 space-y-2 mt-3">
              <li>
                <strong className="text-white">Supabase</strong> — banco de dados, autenticação e armazenamento de
                arquivos (servidores nos EUA/Europa).
              </li>
              <li>
                <strong className="text-white">Vercel</strong> — hospedagem da aplicação web (servidores nos EUA).
              </li>
              <li>
                <strong className="text-white">Resend</strong> — envio de e-mails transacionais e informativos
                (servidores nos EUA).
              </li>
              <li>
                <strong className="text-white">Anthropic</strong> — processamento de linguagem natural pela IA
                (servidores nos EUA). Os dados enviados são usados exclusivamente para gerar a resposta e não são
                utilizados para treinar modelos.
              </li>
              <li>
                <strong className="text-white">Stripe</strong> — processamento de pagamentos com cartão de crédito
                (servidores nos EUA).
              </li>
              <li>
                <strong className="text-white">Abacatepay</strong> — processamento de pagamentos via PIX (Brasil).
              </li>
            </ul>
            <p className="mt-3">
              A transferência internacional de dados para os EUA ocorre com base em cláusulas contratuais padrão
              e/ou no legítimo interesse para a prestação do serviço contratado, nos termos do art. 33 da LGPD.
            </p>
          </section>

          {/* 7. Retenção e Exclusão */}
          <section>
            <h2 className="text-white font-bold text-lg mb-3">7. Retenção e Exclusão de Dados</h2>
            <p>
              Mantemos seus dados pelo tempo em que sua conta estiver ativa e pelo prazo mínimo exigido por lei
              (geralmente 5 anos para registros fiscais). Após o encerramento da conta, os dados são anonimizados
              ou excluídos em até 90 dias, salvo obrigação legal de retenção.
            </p>
            <p className="mt-3">
              Você pode solicitar a exclusão completa da sua conta e dados a qualquer momento por meio de:{' '}
              <strong className="text-white">Configurações → Conta → Excluir minha conta</strong>, ou pelo e-mail{' '}
              <span style={{ color: '#D4AF37' }}>privacidade@marple.com.br</span>.
            </p>
          </section>

          {/* 8. Direitos do Titular */}
          <section>
            <h2 className="text-white font-bold text-lg mb-3">8. Seus Direitos (LGPD)</h2>
            <p>Em conformidade com a Lei 13.709/2018, você tem direito a:</p>
            <ul className="list-disc pl-5 space-y-2 mt-3">
              <li>Confirmar a existência de tratamento e acessar seus dados</li>
              <li>Corrigir dados incompletos, inexatos ou desatualizados</li>
              <li>Solicitar anonimização, bloqueio ou eliminação de dados desnecessários</li>
              <li>Obter informações sobre o compartilhamento com terceiros</li>
              <li>Revogar o consentimento e solicitar a portabilidade dos dados</li>
              <li>Opor-se ao tratamento quando não houver conformidade com a lei</li>
            </ul>
            <p className="mt-3">
              Para exercer qualquer desses direitos, entre em contato com nosso DPO:{' '}
              <span style={{ color: '#D4AF37' }}>privacidade@marple.com.br</span>. Responderemos em até 15 dias úteis.
            </p>
            <p className="mt-3">
              Você também pode recorrer à Autoridade Nacional de Proteção de Dados (ANPD) em{' '}
              <span style={{ color: '#D4AF37' }}>www.gov.br/anpd</span>.
            </p>
          </section>

        </div>
      </div>
    </div>
  )
}
