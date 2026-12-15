/**
 * Implementação da folha de rosto (fs/path/pizzip).
 * Wrapper fino sobre o gerador genérico em lib/folha-rosto.
 */

import { entradaGenericaSeguroDefeso } from '@/lib/folha-rosto/adaptador-seguro-defeso'
import { configFolhaPorTipo } from '@/lib/folha-rosto/config-por-tipo'
import {
  CAMINHO_MODELO_FOLHA_PADRAO,
  assertUmaPaginaHeuristica,
  carregarModeloFolhaRosto,
  compararPartesImutaveisFolha,
  conferirTextosFixosFolha as conferirTextosFixosFolhaGen,
  gerarFolhaRosto,
  modeloFolhaRostoDisponivel,
  resolverCaminhoModeloFolhaRosto,
  textoPlanoFolhaDocx,
  TEXTOS_FIXOS_FOLHA_ESTRUTURA,
} from '@/lib/folha-rosto/gerar-folha-rosto'
import { generoFeminino } from '@/lib/folha-rosto/valores'
import type { EntradaFolhaRosto } from '@/lib/seguro-defeso/folha-rosto-valores'
import {
  conferirFolhaComPeticao,
  formatarLinhaParteAutoraFolha,
  LABELS_PROVAS_FOLHA,
  montarValoresFolhaRosto,
  periodosAnterioresInformativos,
} from '@/lib/seguro-defeso/folha-rosto-valores'

/** @deprecated Use TEXTOS_FIXOS_FOLHA_ESTRUTURA + título SD na config. */
export const TEXTOS_FIXOS_FOLHA_ROSTO = [
  ...TEXTOS_FIXOS_FOLHA_ESTRUTURA,
  'Concessão de Seguro-Defeso 2025/2026',
  'Defeso: 15/11/25 a 15/03/26',
  'Circunstância superveniente: O MPA anunciou a suspensão das entrevistas no ciclo então vigente (22/10/2026) para aperfeiçoamento, sem efeito retroativo presumido.',
] as const

export { CAMINHO_MODELO_FOLHA_PADRAO as CAMINHO_MODELO_FOLHA_ROSTO }

export type ResultadoGeracaoFolha = {
  buffer: Buffer
  valores: ReturnType<typeof montarValoresFolhaRosto>
  divergencias: string[]
  modeloDisponivel: boolean
  avisos: string[]
}

export {
  resolverCaminhoModeloFolhaRosto,
  modeloFolhaRostoDisponivel,
  carregarModeloFolhaRosto,
  textoPlanoFolhaDocx,
  assertUmaPaginaHeuristica,
  compararPartesImutaveisFolha,
}

export function gerarFolhaRostoDocx(
  entrada: EntradaFolhaRosto,
  opts?: {
    caminhoModelo?: string
    modeloBuffer?: Buffer
    logoDataUrl?: string | null
    gerarMesmoComPendencias?: boolean
  },
): ResultadoGeracaoFolha {
  const valores = montarValoresFolhaRosto(entrada)
  const divergencias = conferirFolhaComPeticao(valores.mapa, entrada.dados)
  const gen = entradaGenericaSeguroDefeso(entrada)
  gen.extras = {
    ...gen.extras,
    provas: valores.provas,
  }
  const r = gerarFolhaRosto(gen, opts)
  return {
    buffer: r.buffer,
    valores,
    divergencias,
    modeloDisponivel: r.modeloDisponivel,
    avisos: r.avisos,
  }
}

export function conferirTextosFixosFolha(
  modeloBuffer: Buffer,
  geradoBuffer: Buffer,
): { ok: boolean; faltando: string[] } {
  return conferirTextosFixosFolhaGen(modeloBuffer, geradoBuffer, 'seguro-defeso')
}

/**
 * Prévia HTML das 7 seções com os MESMOS valores/config que alimentam o .docx
 * (mapa de placeholders + configFolhaPorTipo). Não é um resumo paralelo.
 */
export function montarHtmlPreviewFolhaRosto(
  valores: ReturnType<typeof montarValoresFolhaRosto>,
  escritorio: EntradaFolhaRosto['escritorio'],
  opts?: {
    pendenciasQuestionario?: string[]
    logoDataUrl?: string | null
    dadosParteAutora?: EntradaFolhaRosto['dados']
  },
): string {
  const m = valores.mapa
  const cfg = configFolhaPorTipo('seguro-defeso')
  const dados = opts?.dadosParteAutora
  const fem = dados ? generoFeminino(dados) : false
  const perfilBase = fem ? cfg.perfilFeminino : cfg.perfilMasculino
  const linhaDefeso = cfg.linhaValorIdentificacao({})
  const circ =
    cfg.circunstanciaSupervenientePadrao ||
    'O MPA anunciou a suspensão das entrevistas no ciclo então vigente (22/10/2026) para aperfeiçoamento, sem efeito retroativo presumido'

  const mark = (v: string) => {
    const esc = escapeHtml(v)
    if (/\[(?:PENDENTE|COMPLETAR):/i.test(v)) {
      return esc.replace(
        /\[(?:PENDENTE|COMPLETAR): ([^\]]+)\]/gi,
        '<mark style="background:#fef08a;border:1px dashed #CA8A04;padding:0 2px;">[COMPLETAR: $1]</mark>',
      )
    }
    return esc
  }

  const parteAutora = dados
    ? formatarLinhaParteAutoraFolha(dados, m)
    : `${m.NOME}, ${m.NASCIMENTO} (${m.IDADE}) e CPF: ${m.CPF}`

  const temPeriodos =
    Boolean(m['PERÍODOS ANTERIORES']?.trim()) ||
    (dados
      ? periodosAnterioresInformativos(dados.periodosBeneficiosAnteriores)
      : false)
  const sintese04 = temPeriodos
    ? `Parte autora exerce pesca artesanal com RGP desde ${m['ANO RGP']} e concessões em ${m['PERÍODOS ANTERIORES']}. Apesar das provas apresentadas, ${m['SÍNTESE DOS INDEFERIMENTOS']} por respostas consideradas incompatíveis na entrevista, sem individualização do quesito impeditivo.`
    : `Parte autora exerce pesca artesanal com RGP desde ${m['ANO RGP']} e não possui concessões anteriores. Apesar das provas apresentadas, ${m['SÍNTESE DOS INDEFERIMENTOS']} por respostas consideradas incompatíveis na entrevista, sem individualização do quesito impeditivo.`

  const provasRows = LABELS_PROVAS_FOLHA.filter(
    ({ key }) => valores.provas[key],
  )
    .map(
      ({ label }) =>
        `<li style="margin:2px 0;">${escapeHtml(label)}</li>`,
    )
    .join('')

  const nomeEscNorm = (escritorio.nome || '').trim().toLowerCase()
  const advs = escritorio.advogados
    .filter((a) => a.nome.trim())
    .filter(
      (a) => !nomeEscNorm || a.nome.trim().toLowerCase() !== nomeEscNorm,
    )
    .slice(0, 2)
    .map((a) => {
      const oab = (a.oab || '').trim()
      return `<div>${escapeHtml(a.nome)}${oab ? ` — ${escapeHtml(oab)}` : ''}</div>`
    })
    .join('')

  const contatos = [escritorio.telefones, escritorio.email]
    .filter((s) => (s || '').trim())
    .join(' | ')

  const logoHtml = opts?.logoDataUrl?.startsWith('data:image/')
    ? `<div style="text-align:center;margin:0 0 10px;"><img src="${escapeHtml(opts.logoDataUrl)}" alt="" style="max-height:48px;max-width:160px;object-fit:contain;"/></div>`
    : ''
  const nomeEscritorioHtml = escritorio.nome
    ? `<p style="text-align:center;margin:0 0 8px;font-size:12px;color:#334155;">${escapeHtml(escritorio.nome)}</p>`
    : ''

  const h3 =
    'margin:14px 0 6px;font-size:12px;font-weight:700;letter-spacing:0.02em;text-transform:uppercase;'
  const p = 'margin:3px 0;'
  const row = (rotulo: string, valor: string) =>
    `<p style="${p}"><strong>${escapeHtml(rotulo)}:</strong> ${valor}</p>`

  return `<div class="folha-rosto-preview" style="font-family:Georgia,'Times New Roman',serif;font-size:13px;line-height:1.45;color:#111;background:#fff;padding:0;border:0;">
  ${logoHtml}
  ${nomeEscritorioHtml}
  <h2 style="text-align:center;margin:0 0 4px;font-size:16px;">FOLHA DE ROSTO PROCESSUAL</h2>
  <p style="text-align:center;margin:0 0 14px;font-size:12px;color:#334155;">Quadro Sinóptico da Petição Inicial<br/>${escapeHtml(cfg.tituloLinha3)}</p>

  <h3 style="${h3}">01 — Identificação da demanda</h3>
  ${row('Competência', `Juizado Especial Federal – ${mark(m['SUBSEÇÃO – UF'])}`)}
  <p style="${p}">Parte autora: ${mark(parteAutora)}.</p>
  ${row('Perfil', `${escapeHtml(perfilBase)} – ${mark(m['PERFIL DE ESCOLARIDADE'])}`)}
  ${row('Domicílio', mark(m.DOMICÍLIO))}
  ${row('Ré', escapeHtml(cfg.reu))}
  ${row('Objeto da ação', escapeHtml(cfg.objetoAcao))}
  ${row('Valor da causa', mark(m['VALOR DA CAUSA']))}
  <p style="${p}">${escapeHtml(linhaDefeso)}</p>
  ${row('Parcelas pleiteadas', mark(m.PARCELAS))}

  <h3 style="${h3}">02 — Informações para tramitação</h3>
  ${row('Justiça gratuita', 'Requerida')}
  ${row('Tutela de urgência', 'Não requerida')}
  ${row('Prioridade legal', 'Não requerida')}
  ${row('Segredo de justiça', 'Não requerido')}
  ${row('Juízo 100% Digital', 'Sim – adesão expressa')}
  ${row('Instrução concentrada', 'Sim, quando aplicável')}
  ${row('Audiência Una', 'Se necessária à instrução')}
  ${row('Renúncia ao excedente', mark(m['RENÚNCIA AO EXCEDENTE']))}
  ${row('Processo administrativo', 'Exibição integral requerida')}
  ${row('Destaque de honorários', mark(m['DESTAQUE CONFORME CONTRATO']))}

  <h3 style="${h3}">03 — Requerimento administrativo</h3>
  ${row('Número do requerimento', mark(m.PROTOCOLO))}
  ${row('Data do requerimento (DER)', mark(m.DER))}
  ${row('Número do recurso administrativo', mark(m.RECURSO))}
  ${row('Data do recurso administrativo', mark(m['DATA RECURSO']))}
  ${row('Decisão de indeferimento', mark(m['DATA INDEFERIMENTO']))}
  ${row('Decisão recursal', mark(m['DATA DECISÃO RECURSAL']))}

  <h3 style="${h3}">04 — Síntese da controvérsia</h3>
  <p style="${p}">${mark(sintese04)}</p>
  <p style="${p}"><strong>Questão jurídica central:</strong> A análise conjunta da entrevista, das condições pessoais e das provas evidencia o preenchimento dos requisitos legais.</p>
  <p style="${p}"><strong>Circunstância superveniente:</strong> ${escapeHtml(circ)}</p>

  <h3 style="${h3}">05 — Principais elementos probatórios</h3>
  ${provasRows ? `<ul style="margin:4px 0 4px 1.1em;padding:0;">${provasRows}</ul>` : '<p style="margin:3px 0;color:#64748b;"><em>(nenhuma prova marcada)</em></p>'}

  <h3 style="${h3}">06 — Pretensão jurídica</h3>
  ${row('Pedido principal', escapeHtml(cfg.pedidoPrincipal))}
  ${row('Pedido subsidiário', escapeHtml(cfg.pedidoSubsidiario))}

  <h3 style="${h3}">07 — Representação processual e contatos</h3>
  ${advs || '<p style="margin:3px 0;color:#64748b;"><em>(sem advogados)</em></p>'}
  ${row('Poderes especiais', mark(m['PODERES CONFORME PROCURAÇÃO']))}
  ${row('Honorários contratuais', mark(m['DESTAQUE CONFORME CONTRATO E PEDIDO']))}
  ${escritorio.endereco ? `<p style="${p}">${escapeHtml(escritorio.endereco)}</p>` : ''}
  ${contatos ? `<p style="${p}">${escapeHtml(contatos)}</p>` : ''}
  ${
    (opts?.pendenciasQuestionario || []).length
      ? `<h3 style="${h3}">Anexo — campos opcionais vazios</h3><ul style="margin:4px 0 0 1.1em;padding:0;">${(
          opts?.pendenciasQuestionario || []
        )
          .map(
            (pend) =>
              `<li style="margin:2px 0;"><mark style="background:#fef08a;padding:0 2px;">[PENDENTE: ${escapeHtml(pend)}]</mark></li>`,
          )
          .join('')}</ul>`
      : ''
  }
</div>`
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export {
  nomeArquivoFolhaRosto,
  nomeArquivoPeticaoInicial,
  tituloDocumentoSeguroDefeso,
} from '@/lib/seguro-defeso/nomes'