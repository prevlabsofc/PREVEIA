'use client'

import { Download, Eye, FileText, User } from 'lucide-react'
import Link from 'next/link'
import { ChatReplyChips } from '@/components/ia/ChatReplyChips'
import { DocumentoGeradoCard } from '@/components/ia/DocumentoGeradoCard'
import {
  DesambiguarSeguroCard,
  SeguroDefesoColetaCard,
} from '@/components/ia/SeguroDefesoColetaCard'
import {
  SeguroDefesoFaltandoCard,
  SeguroDefesoGeradoCard,
} from '@/components/ia/SeguroDefesoGeradoCard'
import { PeticaoChatCard } from '@/components/ia/peticao/PeticaoChatCard'
import { PreencherModeloPessoalCard } from '@/components/ia/PreencherModeloPessoalCard'
import { CadastroIncompletoCard } from '@/components/cadastro/CadastroIncompletoCard'
import { useCadastroIncompleto } from '@/components/cadastro/CadastroIncompletoProvider'
import { PeticaoAvaliacao } from '@/components/peticao/PeticaoAvaliacao'
import type { IaToolCard } from '@/lib/ia-message'
import type { AlertaRevisao } from '@/lib/ia/revisao-pre-geracao'
import type { ModoAvaliacao } from '@/lib/ia/avaliacao-peca'

export type ToolCardHandlers = {
  onEscolherCliente: (id: string, nome: string) => void
  onConfirmarCliente: (id: string, nome: string, sim: boolean) => void
  onEscolherDocumento: (id: string, formato?: 'abrir' | 'pdf' | 'docx') => void
  onConfirmarCriarPeticao: () => void
  onConfirmarEdicao: (confirmar: boolean) => void
  onCorrigirAlerta: (alerta: AlertaRevisao) => void
  onCorrigirEGerar: () => void
  onGerarMesmoAssim: () => void
  onConfirmarCiencia: () => void
  onAcaoAnexo: (acao: 'corrigir' | 'atualizar' | 'adaptar' | 'gerar_nova') => void
  onCancelarAnexo: () => void
  onUsarModeloPessoal?: (opts: { modeloId?: string | null; abrirUpload?: boolean }) => void
  onEscolherModeloLista?: (modeloId: string, nome: string, pessoal?: boolean) => void
  onPatchPreencherModelo?: (
    patch: Partial<Extract<IaToolCard, { kind: 'preencher_modelo_pessoal' }>>,
  ) => void
  onCarregarClienteModelo?: (clienteId: string) => Promise<Record<string, string> | null>
  onAbrirImportClientes?: (card: Extract<IaToolCard, { kind: 'importar_clientes' }>) => void
  onCancelarImportClientes?: () => void
  onTentarNovamenteCota?: () => void
  /** Chip Avaliar em documento aberto / anexo / pós-geração. */
  onAvaliarPeca?: (opts: {
    documentId?: string | null
    modo?: ModoAvaliacao
    textoPeticao?: string | null
    anexosTexto?: string | null
    agentType?: string | null
  }) => void
  onAplicarSugestaoAvaliacao?: (atual: string, proposto: string) => void
  /** Confirmar / cancelar ação pendente do chat (F2-01). */
  onConfirmarAcaoChat?: (token: string) => void
  onCancelarAcaoChat?: (token: string) => void
  onDesfazerAcaoChat?: (undoToken: string) => void
  onDesambiguarSeguro?: (opcao: 'seguro_defeso' | 'seguro_desemprego_clt') => void
  onAbrirFormularioSeguroDefeso?: (opts: {
    dados: Record<string, string>
    clienteId: string | null
  }) => void
  onPatchColetaSeguroDefeso?: (
    dados: Record<string, string>,
    clienteId: string | null,
  ) => void
  /** Repete geração Seguro-Defeso sem o usuário reenviar os dados. */
  onTentarGerarSeguroDefeso?: () => void
  /** 401 real — login preservando a conversa atual. */
  onEntrarDeNovoSeguroDefeso?: () => void
  /** Chip de resposta rápida (faltantes / próximos passos). */
  onResponderChipChat?: (texto: string) => void
}

export function ToolCardView({
  card,
  isLight,
  handlers,
}: {
  card: IaToolCard
  isLight: boolean
  handlers: ToolCardHandlers
}) {
  const done =
    card.status === 'done' ||
    card.status === 'cancelled' ||
    card.status === 'assumido' ||
    card.status === 'corrigido' ||
    card.status === 'confirmed' ||
    card.status === 'gerado'

  if (card.kind === 'escolher_cliente' || card.kind === 'confirmar_cliente') {
    return (
      <PeticaoChatCard
        isLight={isLight}
        title={card.kind === 'confirmar_cliente' ? 'Confirmar cliente' : 'Qual cliente?'}
        done={done}
      >
        <p className="text-xs mb-2" style={{ color: isLight ? '#444' : '#bbb' }}>
          {card.prompt}
        </p>
        {!done && (
          <div className="space-y-2">
            {card.clientes.map((c) => (
              <div
                key={c.id}
                className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-xl"
                style={{
                  background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(212,175,55,0.2)',
                }}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <User size={14} color="#D4AF37" />
                    <span className="text-sm font-semibold truncate">{c.name}</span>
                  </div>
                  <p className="text-[11px] mt-1" style={{ color: '#888' }}>
                    CPF {c.cpfMascarado}
                    {c.cidade ? ` · ${c.cidade}${c.uf ? `/${c.uf}` : ''}` : ''}
                    {` · ${c.peticoesCount} petição(ões)`}
                  </p>
                </div>
                {card.kind === 'confirmar_cliente' ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
                      style={{ background: 'rgba(34,197,94,0.15)', color: '#22C55E' }}
                      onClick={() => handlers.onConfirmarCliente(c.id, c.name, true)}
                    >
                      Sim, é ela
                    </button>
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
                      style={{ background: 'rgba(255,255,255,0.06)', color: '#aaa' }}
                      onClick={() => handlers.onConfirmarCliente(c.id, c.name, false)}
                    >
                      Não, outra
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
                    style={{
                      background: 'var(--form-btn-primary-bg, #D9A21B)',
                      color: 'var(--form-btn-primary-text, #18213A)',
                    }}
                    onClick={() => handlers.onEscolherCliente(c.id, c.name)}
                  >
                    Esta
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {done && card.escolhidoId && (
          <span>
            Selecionado: {card.clientes.find((x) => x.id === card.escolhidoId)?.name || card.escolhidoId}
          </span>
        )}
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'listar_documentos') {
    return (
      <PeticaoChatCard isLight={isLight} title="Petições encontradas" done={done}>
        <p className="text-xs mb-2" style={{ color: isLight ? '#444' : '#bbb' }}>
          {card.prompt}
        </p>
        <div className="space-y-2">
          {card.documentos.map((d, idx) => (
            <div
              key={d.id}
              className="p-3 rounded-xl"
              style={{
                background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(212,175,55,0.18)',
              }}
            >
              <div className="flex items-start gap-2">
                <FileText size={14} color="#D4AF37" className="mt-0.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold">
                    {idx + 1}. {d.title}
                  </p>
                  <p className="text-[11px]" style={{ color: '#888' }}>
                    {d.tipoLabel}
                    {' · '}
                    {d.createdAt ? new Date(d.createdAt).toLocaleDateString('pt-BR') : '—'}
                    {d.autorNome ? ` · ${d.autorNome}` : ''}
                  </p>
                </div>
              </div>
              {!done && (
                <div className="flex flex-wrap gap-2 mt-2">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold"
                    style={{ background: 'rgba(212,175,55,0.12)', color: '#D4AF37' }}
                    onClick={() => handlers.onEscolherDocumento(d.id, 'abrir')}
                  >
                    <Eye size={11} /> Ver documento
                  </button>
                  <Link
                    href={`/documentos/${d.id}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold"
                    style={{ background: 'rgba(255,255,255,0.06)', color: '#aaa' }}
                  >
                    <Download size={11} /> Editor / PDF
                  </Link>
                </div>
              )}
            </div>
          ))}
        </div>
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'documento_aberto') {
    const d = card.documento
    return (
      <DocumentoGeradoCard
        documentId={d.id}
        title={d.title || 'Documento'}
        text={d.trecho || null}
        agentType={d.agentType}
        clientName={d.clientName}
        fileName={(d.title || 'documento').replace(/\s+/g, '-').toLowerCase()}
        isLight={isLight}
        onAvaliar={
          handlers.onAvaliarPeca
            ? () =>
                handlers.onAvaliarPeca?.({
                  documentId: d.id,
                  modo: 'avaliar',
                  agentType: d.agentType,
                })
            : undefined
        }
      />
    )
  }

  if (card.kind === 'listar_modelos') {
    return (
      <PeticaoChatCard isLight={isLight} title="Modelos" done={done}>
        <p className="text-xs mb-2" style={{ color: '#888' }}>
          {card.prompt}
        </p>
        <ul className="space-y-1.5">
          {card.modelos.map((m) => {
            const pessoal = m.origem?.includes('pessoal') || m.id.length === 36
            return (
              <li key={m.id} className="text-xs flex items-center justify-between gap-2">
                <span className="min-w-0 truncate">{m.nome}</span>
                <span className="flex items-center gap-2 flex-shrink-0">
                  <span style={{ color: '#888' }}>
                    {m.tipo} · {m.origem}
                  </span>
                  {!done && pessoal && !String(m.id).startsWith('padrao:') && (
                    <button
                      type="button"
                      className="px-2 py-1 rounded-lg text-[10px] font-bold"
                      style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37' }}
                      onClick={() => handlers.onEscolherModeloLista?.(m.id, m.nome, true)}
                    >
                      Usar
                    </button>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
        <Link href="/modelos#meus-modelos" className="inline-block mt-2 text-[11px] font-bold" style={{ color: '#D4AF37' }}>
          Abrir Meus modelos →
        </Link>
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'criar_peticao') {
    return (
      <PeticaoChatCard isLight={isLight} title="Iniciar petição" done={done}>
        <p className="text-xs mb-2">{card.prompt}</p>
        <p className="text-sm font-semibold" style={{ color: '#D4AF37' }}>
          {card.agente.agentNome}
        </p>
        {Object.keys(card.dados || {}).length > 0 && (
          <ul className="mt-2 text-[11px] space-y-0.5" style={{ color: '#888' }}>
            {Object.entries(card.dados).slice(0, 12).map(([k, v]) => (
              <li key={k}>
                <strong>{k}</strong>: {v}
              </li>
            ))}
          </ul>
        )}
        {!done && (
          <button
            type="button"
            className="mt-3 px-4 py-2 rounded-xl text-xs font-bold"
            style={{
              background: 'var(--form-btn-primary-bg, #D9A21B)',
              color: 'var(--form-btn-primary-text, #18213A)',
            }}
            onClick={() => handlers.onConfirmarCriarPeticao()}
          >
            Abrir formulário com estes dados
          </button>
        )}
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'editar_documento') {
    return (
      <PeticaoChatCard isLight={isLight} title="Editar documento" done={done}>
        <p className="text-xs mb-2">{card.prompt}</p>
        <p className="text-sm">{card.instrucoes}</p>
        {!done && (
          <div className="flex gap-2 mt-3">
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
              style={{
                background: 'var(--form-btn-primary-bg, #D9A21B)',
                color: 'var(--form-btn-primary-text, #18213A)',
              }}
              onClick={() => handlers.onConfirmarEdicao(true)}
            >
              Abrir prévia ao vivo
            </button>
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
              style={{ color: '#888' }}
              onClick={() => handlers.onConfirmarEdicao(false)}
            >
              Cancelar
            </button>
          </div>
        )}
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'revisao') {
    const precisaCiencia = card.status === 'active' && card.alertas.length > 0
    return (
      <PeticaoChatCard isLight={isLight} title="Revisão antes de gerar" done={done}>
        <p className="text-xs mb-2">{card.prompt}</p>
        <ul className="space-y-2">
          {card.alertas.map((a) => (
            <li
              key={a.id}
              className="p-2.5 rounded-xl text-xs"
              style={{
                background:
                  a.severidade === 'erro' ? 'rgba(239,68,68,0.08)' : 'rgba(234,179,8,0.08)',
                border: `1px solid ${
                  a.severidade === 'erro' ? 'rgba(239,68,68,0.35)' : 'rgba(234,179,8,0.35)'
                }`,
              }}
            >
              <div className="font-bold mb-0.5">{a.label}</div>
              <div style={{ color: isLight ? '#444' : '#ccc' }}>{a.mensagem}</div>
              <div className="mt-1" style={{ color: '#888' }}>
                Sugestão: {a.sugestao}
              </div>
              {card.status === 'active' && (
                <button
                  type="button"
                  className="mt-2 text-[10px] font-bold"
                  style={{ color: '#D4AF37' }}
                  onClick={() => handlers.onCorrigirAlerta(a)}
                >
                  Corrigir
                </button>
              )}
            </li>
          ))}
        </ul>
        {precisaCiencia && (
          <div className="flex flex-wrap gap-2 mt-3">
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
              style={{
                background: 'var(--form-btn-primary-bg, #D9A21B)',
                color: 'var(--form-btn-primary-text, #18213A)',
              }}
              onClick={() => handlers.onCorrigirEGerar()}
            >
              Corrigir e gerar
            </button>
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
              style={{ background: 'rgba(239,68,68,0.12)', color: '#f87171' }}
              onClick={() => handlers.onGerarMesmoAssim()}
            >
              Gerar mesmo assim
            </button>
          </div>
        )}
        {card.status === 'active' && card.ciencia === undefined && false}
        {/* Confirmação de ciência é pedida via prompt no handler onGerarMesmoAssim */}
        {card.ciencia && (
          <p className="text-[10px] mt-2" style={{ color: '#888' }}>
            Ciência registrada em {new Date(card.ciencia.confirmedAt).toLocaleString('pt-BR')}
            {card.ciencia.userName ? ` por ${card.ciencia.userName}` : ''}.
          </p>
        )}
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'analise_anexo') {
    const a = card.analise
    return (
      <PeticaoChatCard
        isLight={isLight}
        title="Análise do anexo"
        done={card.status === 'confirmed' || card.status === 'cancelled'}
      >
        <p className="text-xs mb-2">{card.prompt}</p>
        <dl className="text-[11px] space-y-1">
          {a.tipoPeca && (
            <div>
              <strong>Tipo:</strong> {a.tipoPeca}
            </div>
          )}
          {a.beneficio && (
            <div>
              <strong>Benefício:</strong> {a.beneficio}
            </div>
          )}
          {a.juizo && (
            <div>
              <strong>Juízo:</strong> {a.juizo}
            </div>
          )}
          {a.partes && a.partes.length > 0 && (
            <div>
              <strong>Partes:</strong> {a.partes.join('; ')}
            </div>
          )}
          {a.dadosEncontrados && Object.keys(a.dadosEncontrados).length > 0 && (
            <div>
              <strong>Dados:</strong>{' '}
              {Object.entries(a.dadosEncontrados)
                .map(([k, v]) => `${k}=${v}`)
                .join(' · ')}
            </div>
          )}
          {a.faltandoOuErrado && a.faltandoOuErrado.length > 0 && (
            <div>
              <strong>Atenção:</strong>
              <ul className="list-disc ml-4 mt-1">
                {a.faltandoOuErrado.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          )}
          {a.resumo && <p className="mt-2" style={{ color: '#888' }}>{a.resumo}</p>}
        </dl>
        {card.status === 'pending' && (
          <div className="flex flex-wrap gap-2 mt-3">
            {(
              [
                ['corrigir', 'Corrigir'],
                ['atualizar', 'Atualizar dados'],
                ['adaptar', 'Adaptar p/ outro cliente'],
                ['gerar_nova', 'Gerar nova a partir dela'],
              ] as const
            ).map(([acao, label]) => (
              <button
                key={acao}
                type="button"
                className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold"
                style={{ background: 'rgba(212,175,55,0.12)', color: '#D4AF37' }}
                onClick={() => handlers.onAcaoAnexo(acao)}
              >
                {label}
              </button>
            ))}
            {handlers.onAvaliarPeca && (
              <button
                type="button"
                className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold"
                style={{ background: 'rgba(212,175,55,0.12)', color: '#D4AF37' }}
                onClick={() =>
                  handlers.onAvaliarPeca?.({
                    modo: 'avaliar',
                    agentType: a.beneficio || a.tipoPeca || null,
                  })
                }
              >
                Avaliar
              </button>
            )}
            <button
              type="button"
              className="px-2.5 py-1.5 rounded-lg text-[10px]"
              style={{ color: '#888' }}
              onClick={() => handlers.onCancelarAnexo()}
            >
              Cancelar
            </button>
          </div>
        )}
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'avaliacao_peca') {
    return (
      <PeticaoChatCard
        isLight={isLight}
        title="Avaliação da peça"
        done={card.status === 'cancelled'}
      >
        {!(card.documentId || card.textoPeticao) && (
          <p className="text-xs mb-2" style={{ color: isLight ? '#444' : '#bbb' }}>
            {card.prompt || 'Avaliação sob demanda — nada se aplica sozinho.'}
          </p>
        )}
        {card.status === 'error' && card.erro && (
          <div className="space-y-2 mb-2">
            <p className="text-[11px]" style={{ color: '#F87171' }}>
              {card.erro}
            </p>
          </div>
        )}
        {(card.status === 'loading' || card.status === 'ready' || !card.status) &&
          (card.documentId || card.textoPeticao) && (
            <PeticaoAvaliacao
              text={card.textoPeticao || ''}
              onTextChange={(t) => {
                if (card.textoPeticao != null) {
                  handlers.onAplicarSugestaoAvaliacao?.(card.textoPeticao, t)
                }
              }}
              documentId={card.documentId}
              agentType={card.agentType}
              anexosTexto={card.anexosTexto}
              isLight={isLight}
              autoStart
              modoInicial={card.modo}
            />
          )}
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'preencher_modelo_pessoal') {
    return (
      <PreencherModeloPessoalCard
        card={card}
        isLight={isLight}
        handlers={{
          onPatch: (patch) => handlers.onPatchPreencherModelo?.(patch),
          onCarregarCliente: handlers.onCarregarClienteModelo,
        }}
      />
    )
  }

  if (card.kind === 'usar_modelo_pessoal') {
    return (
      <PeticaoChatCard isLight={isLight} title="Meu modelo" done={done}>
        <p className="flex items-start gap-1.5 text-[11px] mb-2" style={{ color: '#9CA3AF' }}>
          <span aria-hidden>ⓘ</span>
          <span>
            Cópia fiel (mesmo layout) só com Word (.docx). PDF vira um modelo novo parecido — revise o visual.
          </span>
        </p>
        <p className="text-xs mb-2" style={{ color: '#888' }}>
          {card.prompt}
        </p>
        {card.modeloNome && (
          <p className="text-sm font-semibold" style={{ color: '#D4AF37' }}>
            {card.modeloNome}
            {card.autorNome ? ` · Modelo de ${card.autorNome}` : ''}
          </p>
        )}
        {!done && (
          <div className="flex flex-wrap gap-2 mt-3">
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
              style={{
                background: 'var(--form-btn-primary-bg, #D9A21B)',
                color: 'var(--form-btn-primary-text, #18213A)',
              }}
              onClick={() =>
                handlers.onUsarModeloPessoal?.({
                  modeloId: card.modeloId,
                  abrirUpload: card.abrirUpload,
                })
              }
            >
              {card.abrirUpload ? 'Enviar meu modelo' : 'Preencher variáveis'}
            </button>
            <Link href="/modelos#meus-modelos" className="px-3 py-1.5 rounded-lg text-[11px] font-bold" style={{ color: '#D4AF37' }}>
              Abrir Meus modelos →
            </Link>
          </div>
        )}
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'importar_clientes') {
    return (
      <PeticaoChatCard isLight={isLight} title="Cadastro de clientes" done={done}>
        <p className="text-xs mb-2" style={{ color: isLight ? '#444' : '#bbb' }}>
          {card.prompt}
        </p>
        {card.resultado?.mensagem ? (
          <p className="text-sm font-semibold" style={{ color: '#D4AF37' }}>
            {card.resultado.mensagem}
          </p>
        ) : (
          <p className="text-sm font-semibold mb-3" style={{ color: '#D4AF37' }}>
            {card.clientesCount} cliente{card.clientesCount === 1 ? '' : 's'}
            {card.fileName ? ` · ${card.fileName}` : ''}
          </p>
        )}
        {!done && (
          <div className="flex flex-wrap gap-2 mt-2">
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
              style={{
                background: 'var(--form-btn-primary-bg, #D9A21B)',
                color: 'var(--form-btn-primary-text, #18213A)',
              }}
              onClick={() => handlers.onAbrirImportClientes?.(card)}
            >
              Cadastrar {card.clientesCount} cliente{card.clientesCount === 1 ? '' : 's'}
            </button>
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg text-[11px]"
              style={{ color: '#888' }}
              onClick={() => handlers.onCancelarImportClientes?.()}
            >
              Agora não
            </button>
          </div>
        )}
        {done && card.resultado?.importId && (
          <Link
            href={`/clientes?importId=${card.resultado.importId}`}
            className="text-xs font-bold"
            style={{ color: '#D4AF37' }}
          >
            Ver clientes importados →
          </Link>
        )}
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'erro_cota') {
    return (
      <PeticaoChatCard isLight={isLight} title="Cota indisponível" done={done}>
        <p className="text-xs mb-3" style={{ color: isLight ? '#991B1B' : '#FCA5A5' }}>
          {card.prompt ||
            'Não consegui verificar sua cota agora. Tente de novo em instantes.'}
        </p>
        {!done && (
          <button
            type="button"
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
            style={{
              background: 'var(--form-btn-primary-bg, #D9A21B)',
              color: 'var(--form-btn-primary-text, #18213A)',
            }}
            onClick={() => handlers.onTentarNovamenteCota?.()}
          >
            Tentar novamente
          </button>
        )}
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'cadastro_incompleto') {
    return (
      <CadastroIncompletoNoChat
        isLight={isLight}
        nomeArea={card.nomeArea || 'esta ação'}
        done={done}
      />
    )
  }

  if (card.kind === 'confirmar_acao') {
    const pending = card.status === 'pending' || !card.status
    return (
      <PeticaoChatCard isLight={isLight} title="Confirmar ação" done={!pending}>
        <p className="text-xs mb-2" style={{ color: isLight ? '#444' : '#bbb' }}>
          {card.prompt}
        </p>
        {card.cota && (
          <p className="text-[11px] mb-3" style={{ color: '#888' }}>
            Cota ({card.cota.tipo}): {card.cota.usado}/{card.cota.limite}
            {card.cota.quantidade > 1 ? ` · usa ${card.cota.quantidade}` : ''}
          </p>
        )}
        {pending && (
          <div className="flex gap-2">
            <button
              type="button"
              className="flex-1 py-2 rounded-xl text-[11px] font-semibold"
              style={{
                background: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
                border: isLight
                  ? '1px solid rgba(0,0,0,0.1)'
                  : '1px solid rgba(255,255,255,0.12)',
                color: isLight ? '#333' : '#EEE',
              }}
              onClick={() => handlers.onCancelarAcaoChat?.(card.token)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="flex-1 py-2 rounded-xl text-[11px] font-bold"
              style={{
                background: 'var(--form-btn-primary-bg, #D9A21B)',
                color: 'var(--form-btn-primary-text, #18213A)',
              }}
              onClick={() => handlers.onConfirmarAcaoChat?.(card.token)}
            >
              Confirmar
            </button>
          </div>
        )}
        {!pending && (
          <p
            className="text-[11px]"
            style={{ color: card.status === 'error' ? '#ef4444' : '#888' }}
          >
            {card.status === 'cancelled'
              ? 'Cancelada'
              : card.status === 'error'
                ? 'Falha ao executar — tente de novo'
                : 'Confirmada'}
          </p>
        )}
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'resultado_acao') {
    const ok = card.ok && card.status !== 'error'
    const btnBase =
      'min-h-[44px] px-3.5 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center'
    const border = isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)'
    const bg = isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.05)'
    return (
      <PeticaoChatCard
        isLight={isLight}
        title={ok ? 'Ação concluída' : 'Ação não executada'}
        done
      >
        <p className="text-xs mb-3" style={{ color: isLight ? '#333' : '#ddd' }}>
          {ok ? `${card.prompt}${card.prompt.includes('✓') ? '' : ' ✓'}` : card.prompt}
        </p>
        <div className="flex flex-wrap gap-2 items-center">
          {ok && card.href && (
            <Link
              href={card.href}
              className={btnBase}
              style={{
                background: 'rgba(212,175,55,0.22)',
                border: '1px solid rgba(212,175,55,0.5)',
                color: isLight ? '#18213A' : '#F5F0E6',
              }}
            >
              {card.hrefLabel || 'Abrir'}
            </Link>
          )}
          {ok &&
            card.undoToken &&
            card.status !== 'undone' &&
            (!card.undoExpiresAt ||
              new Date(card.undoExpiresAt).getTime() > Date.now()) && (
              <button
                type="button"
                className={btnBase}
                style={{ background: bg, border: `1px solid ${border}`, color: isLight ? '#18213A' : '#F5F0E6' }}
                onClick={() => handlers.onDesfazerAcaoChat?.(card.undoToken!)}
              >
                Desfazer
              </button>
            )}
          {card.status === 'undone' && (
            <span className="text-[11px]" style={{ color: '#888' }}>
              Desfeita
            </span>
          )}
        </div>
        {ok && card.chips && card.chips.length > 0 && (
          <ChatReplyChips
            chips={card.chips}
            isLight={isLight}
            onSelect={(v) => handlers.onResponderChipChat?.(v)}
          />
        )}
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'aviso_documento') {
    return (
      <PeticaoChatCard isLight={isLight} title="Documento" done={done}>
        <p className="text-xs" style={{ color: isLight ? '#92400E' : '#FBBF24' }}>
          {card.prompt}
        </p>
      </PeticaoChatCard>
    )
  }

  if (card.kind === 'desambiguar_seguro') {
    return (
      <DesambiguarSeguroCard
        isLight={isLight}
        prompt={card.prompt}
        done={done}
        escolhido={card.escolhido}
        onEscolher={(opcao) => handlers.onDesambiguarSeguro?.(opcao)}
      />
    )
  }

  if (card.kind === 'coleta_seguro_defeso') {
    return (
      <SeguroDefesoColetaCard
        isLight={isLight}
        prompt={card.prompt}
        dadosIniciais={card.dados}
        clienteIdInicial={card.clienteId}
        done={done}
        onAbrirFormularioCompleto={(opts) =>
          handlers.onAbrirFormularioSeguroDefeso?.(opts)
        }
        onPatch={(dados, clienteId) =>
          handlers.onPatchColetaSeguroDefeso?.(dados, clienteId)
        }
      />
    )
  }

  if (card.kind === 'seguro_defeso_faltando') {
    return (
      <SeguroDefesoFaltandoCard
        isLight={isLight}
        prompt={card.prompt}
        faltantes={card.faltantes}
        assumirNao={card.assumirNao}
        perguntarFolha={card.perguntarFolha}
        done={done}
        onResponderChip={handlers.onResponderChipChat}
      />
    )
  }

  if (card.kind === 'seguro_defeso_gerado') {
    return (
      <SeguroDefesoGeradoCard
        isLight={isLight}
        documentId={card.documentId}
        title={card.title}
        resumo={card.resumo}
        avisoTeste={card.avisoTeste}
        avisoFiguras={card.avisoFiguras}
        avisos={card.avisos}
        linhaAssumidos={card.linhaAssumidos}
        hrefResultado={card.hrefResultado}
        formDataProp={card.formData}
        textoProp={card.texto}
        erro={card.erro}
        codigo={card.codigo}
        onTentarDeNovo={handlers.onTentarGerarSeguroDefeso}
        onEntrarDeNovo={handlers.onEntrarDeNovoSeguroDefeso}
        onChipProximoPasso={handlers.onResponderChipChat}
        onAnexarFiguras={
          handlers.onAbrirFormularioSeguroDefeso
            ? () =>
                handlers.onAbrirFormularioSeguroDefeso?.({
                  dados: card.formData,
                  clienteId: null,
                })
            : undefined
        }
      />
    )
  }

  if (card.kind === 'salario_maternidade_faltando') {
    return (
      <SeguroDefesoFaltandoCard
        isLight={isLight}
        prompt={card.prompt}
        faltantes={card.faltantes}
        perguntarFolha={card.perguntarFolha}
        done={done}
        onResponderChip={handlers.onResponderChipChat}
        titulo="Salário-Maternidade — faltam dados"
        tituloResolvido="Salário-Maternidade — resolvido"
      />
    )
  }

  if (card.kind === 'salario_maternidade_gerado') {
    const href =
      card.hrefResultado ||
      (card.documentId ? `/documentos/${card.documentId}` : null)
    return (
      <PeticaoChatCard
        isLight={isLight}
        title={card.title || 'Salário-Maternidade'}
        done={card.status !== 'error'}
        error={card.status === 'error'}
      >
        {card.erro ? (
          <p className="text-xs text-red-500">{card.erro}</p>
        ) : (
          <p className="text-xs" style={{ color: isLight ? '#444' : '#bbb' }}>
            {card.prompt}
          </p>
        )}
        {href ? (
          <Link
            href={href}
            className="inline-flex mt-2 items-center gap-1 text-[12px] font-bold"
            style={{ color: '#D4AF37' }}
          >
            Abrir documento →
          </Link>
        ) : null}
        {handlers.onResponderChipChat && card.status !== 'error' ? (
          <ChatReplyChips
            isLight={isLight}
            chips={[
              { label: 'Abrir documento', value: 'abrir_documento', primary: true },
              { label: 'Baixar .docx', value: 'baixar_docx' },
              { label: 'Enviar por e-mail', value: 'enviar_email' },
            ]}
            onSelect={(v) => {
              if (v === 'abrir_documento' && href) {
                window.location.href = href
                return
              }
              handlers.onResponderChipChat?.(v)
            }}
          />
        ) : null}
      </PeticaoChatCard>
    )
  }

  return null
}

function CadastroIncompletoNoChat({
  isLight,
  nomeArea,
  done,
}: {
  isLight: boolean
  nomeArea: string
  done: boolean
}) {
  const { progresso, atuarSemEscritorio, podeAtuarSemEscritorio, refresh } =
    useCadastroIncompleto()
  if (done || !progresso || progresso.completo) return null
  return (
    <CadastroIncompletoCard
      progresso={progresso}
      nomeArea={nomeArea}
      isLight={isLight}
      compact
      onAtuarSemEscritorio={
        podeAtuarSemEscritorio
          ? async () => {
              const ok = await atuarSemEscritorio()
              if (ok) await refresh()
            }
          : undefined
      }
    />
  )
}

/** Modal simples de ciência para "Gerar mesmo assim". */
export function ModalCienciaAlertas({
  open,
  isLight,
  onConfirm,
  onCancel,
}: {
  open: boolean
  isLight: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.55)' }}
      onClick={onCancel}
    >
      <div
        className="max-w-md w-full rounded-2xl p-5"
        style={{
          background: isLight ? '#fff' : '#16140f',
          border: '1px solid rgba(212,175,55,0.35)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-bold mb-2" style={{ color: '#D4AF37' }}>
          Confirmar geração com alertas
        </h3>
        <p className="text-xs mb-4" style={{ color: isLight ? '#333' : '#ccc' }}>
          Estou ciente dos alertas e assumo a responsabilidade pelo conteúdo.
        </p>
        <div className="flex gap-2 justify-end">
          <button type="button" className="px-3 py-1.5 text-xs" style={{ color: '#888' }} onClick={onCancel}>
            Voltar
          </button>
          <button
            type="button"
            className="px-3 py-1.5 rounded-lg text-xs font-bold"
            style={{
              background: 'var(--form-btn-primary-bg, #D9A21B)',
              color: 'var(--form-btn-primary-text, #18213A)',
            }}
            onClick={onConfirm}
          >
            Confirmar e gerar
          </button>
        </div>
      </div>
    </div>
  )
}
