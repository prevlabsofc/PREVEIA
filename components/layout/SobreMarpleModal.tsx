'use client'

type Props = {
  open: boolean
  isLight?: boolean
  onClose: () => void
}

/** Modal institucional "Sobre o Marple" — conteúdo estável (fallback da logo). */
export function SobreMarpleModal({ open, isLight, onClose }: Props) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(12px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Sobre o Marple"
      data-testid="sobre-marple-modal"
    >
      <div
        className="w-full max-w-2xl rounded-3xl p-8 overflow-auto max-h-[85vh]"
        style={{
          background: isLight ? '#FFFFFF' : '#0A0A0A',
          border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.25)',
          boxShadow: isLight
            ? '0 20px 60px rgba(0,0,0,0.12)'
            : '0 20px 60px rgba(0,0,0,0.7)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                overflow: 'hidden',
                background: '#1A1A14',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="Marple"
                style={{ width: '80%', height: '80%', objectFit: 'contain' }}
              />
            </div>
            <div>
              <div className="text-2xl font-black">
                <span className="text-gradient-gold">Mar</span>
                <span style={{ color: isLight ? '#1E1E1E' : '#ffffff' }}>ple</span>
              </div>
              <div
                className="text-[10px] tracking-[0.25em]"
                style={{ color: isLight ? '#9E9E9E' : '#6b7280' }}
              >
                INTELIGÊNCIA JURÍDICA COM IA
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ color: isLight ? '#9E9E9E' : '#6b7280', fontSize: 22, lineHeight: 1 }}
            aria-label="Fechar"
          >
            ×
          </button>
        </div>
        <div
          className="space-y-5 text-sm leading-relaxed"
          style={{ color: isLight ? '#374151' : '#d1d5db' }}
        >
          <p className="text-base" style={{ color: isLight ? '#1E1E1E' : '#ffffff' }}>
            O <strong className="text-gradient-gold">Marple</strong> é uma plataforma SaaS de
            inteligência artificial voltada para advogados especializados em Direito
            Previdenciário brasileiro.
          </p>
          <div>
            <h3
              className="font-bold mb-2"
              style={{ color: isLight ? '#A8770F' : '#F5C518' }}
            >
              Nossa Missão
            </h3>
            <p>
              Democratizar o acesso à tecnologia jurídica de ponta, permitindo que advogados
              previdenciaristas atuem com mais precisão, velocidade e confiança — sem abrir mão
              do julgamento humano.
            </p>
          </div>
          <div>
            <h3
              className="font-bold mb-2"
              style={{ color: isLight ? '#A8770F' : '#F5C518' }}
            >
              O que o Marple faz
            </h3>
            <ul className="space-y-1.5 pl-4">
              <li>• Geração de petições previdenciárias com IA (31 agentes especializados)</li>
              <li>
                • Análise previdenciária completa com parecer técnico, histórico jurídico e
                antecedentes
              </li>
              <li>• IA Consultora jurídica com histórico permanente de conversas</li>
              <li>• Gestão completa de clientes com importação/exportação em massa</li>
              <li>• Banco de jurisprudências próprio e atualizável</li>
              <li>• Gestão de equipe com estatísticas por membro</li>
              <li>• Pagamentos via PIX e cartão de crédito</li>
            </ul>
          </div>
          <div>
            <h3
              className="font-bold mb-2"
              style={{ color: isLight ? '#A8770F' : '#F5C518' }}
            >
              Importante
            </h3>
            <p>
              O Marple é um{' '}
              <strong style={{ color: isLight ? '#1E1E1E' : '#ffffff' }}>
                acelerador com revisão humana
              </strong>
              . Todas as peças e análises geradas pela IA devem ser revisadas e assinadas pelo
              advogado responsável antes de qualquer uso profissional.
            </p>
          </div>
          <div>
            <h3
              className="font-bold mb-2"
              style={{ color: isLight ? '#A8770F' : '#F5C518' }}
            >
              Contato
            </h3>
            <p>
              Suporte: <span style={{ color: '#D4AF37' }}>suporte@marple.com.br</span>
            </p>
            <p>
              Privacidade: <span style={{ color: '#D4AF37' }}>privacidade@marple.com.br</span>
            </p>
          </div>
          <div
            className="pt-2 border-t"
            style={{ borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)' }}
          >
            <p
              className="text-xs text-center"
              style={{ color: isLight ? '#9E9E9E' : '#6b7280' }}
            >
              © 2026 Marple · Versão 1.0.0 · Todos os direitos reservados
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
