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

export default function PrivacidadePage() {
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
          <h1 className="text-3xl font-black mb-2" style={{ color: heading }}>Política de Privacidade</h1>
          <p className="text-sm mb-8" style={{ color: muted }}>
            Versão {TERMOS_VERSAO_ATUAL} · Última atualização: 13 de dezembro de 2026
          </p>
        </FadeUp>

        <div className="space-y-6 text-sm leading-relaxed" style={{ color: body }}>

          <FadeUp index={1}>
            <section>
              <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>1. Quem Somos e Papéis LGPD</h2>
              <p>
                O <strong style={{ color: strong }}>Marple</strong> é uma plataforma de inteligência artificial para auxílio
                jurídico, operada pela <strong style={{ color: strong }}>Prev Labs</strong>, destinada a advogados
                inscritos na OAB.
              </p>
              <ul className="list-disc pl-5 space-y-2 mt-3">
                <li>
                  <strong style={{ color: strong }}>Escritório / advogado = CONTROLADOR</strong> dos dados pessoais dos
                  clientes do escritório (incluindo dados sensíveis de saúde, quando houver).
                </li>
                <li>
                  <strong style={{ color: strong }}>Marple = OPERADOR</strong>, tratando esses dados sob instrução do
                  controlador para prestar o serviço.
                </li>
              </ul>
              <p className="mt-3">
                Em relação aos dados cadastrais do próprio advogado usuário, o Marple atua como controlador para
                fins de conta, autenticação, faturamento e suporte.
              </p>
              <p className="mt-3">
                <strong style={{ color: strong }}>Encarregado (DPO):</strong>{' '}
                <span style={{ color: '#D4AF37' }}>privacidade@marple.com.br</span>
              </p>
            </section>
          </FadeUp>

          <FadeUp index={2}>
          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>2. Dados Tratados</h2>
            <ul className="list-disc pl-5 space-y-2 mt-3">
              <li>
                <strong style={{ color: strong }}>Dados do advogado:</strong> nome, e-mail, CPF, OAB, UF, WhatsApp,
                endereço profissional, dados de uso e de pagamento (processados por operadores de pagamento).
              </li>
              <li>
                <strong style={{ color: strong }}>Dados dos clientes do escritório:</strong> identificação, contato,
                documentos, processos, petições e, quando aplicável,{' '}
                <strong style={{ color: strong }}>dados sensíveis de saúde</strong> (ex.: laudos, perícias, CIDs, CNIS
                com informações previdenciárias vinculadas à capacidade laborativa).
              </li>
              <li>
                <strong style={{ color: strong }}>Dados de acesso:</strong> IP (inclusive no aceite dos Termos), logs de
                autenticação e registro de abertura de documentos sensíveis.
              </li>
            </ul>
          </section>
          </FadeUp>

          <FadeUp index={3}>
          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>3. Finalidades e Bases Legais</h2>
            <ul className="list-disc pl-5 space-y-2 mt-3">
              <li>
                <strong style={{ color: strong }}>Prestação do serviço</strong> — execução de contrato (art. 7º, V):
                {/* TODO-INTEGRACAO: validar com o Fernando. */}
                conta, geração de documentos, gestão de clientes, cálculos automáticos e indicação de fontes
                para o advogado conferir.
              </li>
              <li>
                <strong style={{ color: strong }}>Processamento por IA</strong> — execução de contrato: envio de trechos
                e documentos necessários ao subprocessador Anthropic para gerar respostas e peças de apoio.
              </li>
              <li>
                <strong style={{ color: strong }}>Segurança e auditoria</strong> — legítimo interesse / obrigação legal:
                logs de acesso a documentos sensíveis, aceite de termos (versão, data/hora, IP).
              </li>
              <li>
                <strong style={{ color: strong }}>Comunicações essenciais</strong> — execução de contrato; e-mails
                informativos — legítimo interesse, com descadastro disponível.
              </li>
            </ul>
          </section>
          </FadeUp>

          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>4. Processamento por IA (Anthropic)</h2>
            <p>
              Conteúdos necessários à geração de respostas e peças podem ser enviados à{' '}
              <strong style={{ color: strong }}>Anthropic</strong> (suboperador, transferência internacional —
              TODO-VALIDAR localização dos servidores nos termos vigentes do fornecedor:{' '}
              <a
                href="https://www.anthropic.com/legal/commercial-terms"
                target="_blank"
                rel="noreferrer"
                style={{ color: '#D4AF37' }}
              >
                anthropic.com/legal/commercial-terms
              </a>
              ). O envio ocorre só pela API contratada. O Marple <strong style={{ color: strong }}>não treina
              modelos próprios</strong> com dados de clientes.
            </p>
            <p className="mt-3">
              TODO-VALIDAR se a Anthropic treina ou não com dados da API comercial: conferir a cláusula
              vigente no link acima antes de afirmar isso a clientes. A memória do Marple é sanitizada para
              não persistir CPF, NB, e-mail, telefone, endereço ou nomes completos de clientes.
            </p>
          </section>

          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>5. Armazenamento e Segurança</h2>
            <p>
              Dados e arquivos são armazenados em infraestrutura do Supabase (banco e Storage), com acesso
              controlado por escritório/usuário. Arquivos de clientes são acessados via{' '}
              <strong style={{ color: strong }}>links assinados e temporários</strong> — não por URLs públicas
              permanentes. Aberturas de laudos, perícias e CNIS podem ser registradas para o sócio fundador do escritório.
            </p>
          </section>

          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>6. Retenção</h2>
            <p>
              Dados da conta do advogado: enquanto a conta estiver ativa e pelos prazos legais mínimos (ex.:
              registros fiscais). Após encerramento, anonimização ou exclusão em até 90 dias, salvo obrigação legal.
            </p>
            <p className="mt-3">
              <strong style={{ color: strong }}>Anexos de clientes:</strong> permanecem enquanto o caso estiver ativo.
              Após o encerramento (cliente arquivado), o escritório define retenção adicional (padrão{' '}
              <strong style={{ color: strong }}>12 meses</strong>), configurável em{' '}
              <strong style={{ color: strong }}>Ajustes → Privacidade e dados</strong>. O sistema avisa 7 dias antes e
              então exclui anexos e resumos, registrando a exclusão. O controlador também pode usar{' '}
              <strong style={{ color: strong }}>Apagar dados deste cliente</strong> a qualquer momento.
            </p>
          </section>

          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>7. Direitos do Titular</h2>
            <p>Nos termos da LGPD, o titular pode solicitar confirmação, acesso, correção, anonimização, eliminação,
              informação sobre compartilhamento, portabilidade e oposição, quando cabível.</p>
            <p className="mt-3">
              Contato do DPO: <span style={{ color: '#D4AF37' }}>privacidade@marple.com.br</span> (resposta em até
              15 dias úteis). Também é possível recorrer à ANPD (
              <span style={{ color: '#D4AF37' }}>www.gov.br/anpd</span>).
            </p>
            <p className="mt-3">
              Para dados de clientes do escritório, o pedido deve ser dirigido prioritariamente ao{' '}
              <strong style={{ color: strong }}>controlador (escritório)</strong>; o Marple coopera como operador.
            </p>
          </section>

          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>8. Suboperadores (em uso no código)</h2>
            <ul className="list-disc pl-5 space-y-2 mt-3">
              <li><strong style={{ color: strong }}>Supabase</strong> — banco, autenticação e Storage</li>
              <li><strong style={{ color: strong }}>Vercel</strong> — hospedagem da aplicação</li>
              <li><strong style={{ color: strong }}>Anthropic</strong> — API de IA</li>
              <li><strong style={{ color: strong }}>Resend</strong> — e-mail transacional</li>
              <li><strong style={{ color: strong }}>Cloudflare Turnstile</strong> — desafio anti-abuso no login/cadastro</li>
              <li><strong style={{ color: strong }}>Asaas</strong> e <strong style={{ color: strong }}>InfinitePay</strong> — pagamentos (além de Stripe, ainda presente no código)</li>
              <li><strong style={{ color: strong }}>Sentry</strong> — erros (com scrubbing de CPF/e-mail/NB)</li>
              <li><strong style={{ color: strong }}>PostHog</strong> — analytics de produto só após consentimento de cookies</li>
              <li><strong style={{ color: strong }}>Meta (WhatsApp Cloud API)</strong> — mensagens quando o escritório ativa o canal</li>
            </ul>
            <p className="mt-3 text-xs" style={{ color: muted }}>
              Lista conferida no código em 13/12/2026. Detalhes em docs/lgpd/suboperadores.md.
            </p>
          </section>

          <section>
            <h2 className="font-bold text-lg mb-3" style={{ color: heading }}>9. Cookies</h2>
            <p>
              Cookies essenciais: sessão de autenticação e preferência de tema. Analytics (PostHog) só é
              iniciado se você aceitar no banner; recusar não essenciais impede essa coleta. Não usamos
              cookies de publicidade de terceiros.
            </p>
            <p className="mt-3">
              Sentry registra erros técnicos com filtros para não incluir CPF, e-mail, NB ou corpo de
              petições. PostHog mascara textos da interface.
            </p>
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
