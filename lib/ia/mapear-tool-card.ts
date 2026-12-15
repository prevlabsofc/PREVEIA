/**
 * Converte resultado de ferramenta da API em IaToolCard para a UI.
 */

import type { IaToolCard } from '@/lib/ia-message'
import type { ClienteToolCard, DocumentoToolCard } from '@/lib/ia/tools'
import type { AgenteDetectado } from '@/lib/ia/detectar-agente'

export function mapearToolResultParaCard(
  name: string,
  result: unknown,
): IaToolCard | null {
  if (!result || typeof result !== 'object') return null
  const r = result as Record<string, unknown>
  const ui = String(r.ui || '')

  if (ui === 'escolher_cliente' || ui === 'confirmar_cliente' || r.precisaEscolherCliente) {
    const clientes = (Array.isArray(r.clientes) ? r.clientes : []) as ClienteToolCard[]
    if (!clientes.length) return null
    return {
      kind: clientes.length > 1 || ui === 'escolher_cliente' ? 'escolher_cliente' : 'confirmar_cliente',
      prompt: String(r.prompt || 'Qual cliente?'),
      clientes,
      status: 'active',
    }
  }

  if (ui === 'listar_documentos') {
    const documentos = (Array.isArray(r.documentos) ? r.documentos : []) as DocumentoToolCard[]
    const clienteNome =
      (typeof r.clienteNome === 'string' && r.clienteNome) ||
      (typeof r.cliente_nome === 'string' && r.cliente_nome) ||
      documentos.find((d) => d.clientName)?.clientName ||
      null
    return {
      kind: 'listar_documentos',
      prompt: String(r.prompt || 'Documentos encontrados'),
      documentos,
      clienteNome,
      status: 'active',
    }
  }

  if (ui === 'documento_aberto' && r.documento && typeof r.documento === 'object') {
    const d = r.documento as Record<string, unknown>
    return {
      kind: 'documento_aberto',
      documento: {
        id: String(d.id),
        title: String(d.title || 'Documento'),
        agentType: d.agentType ? String(d.agentType) : null,
        clientName: d.clientName ? String(d.clientName) : null,
        createdAt: d.createdAt ? String(d.createdAt) : undefined,
        fileUrl: d.fileUrl ? String(d.fileUrl) : null,
        trecho: d.trecho ? String(d.trecho) : undefined,
        temContent: Boolean(d.temContent),
      },
      status: 'active',
    }
  }

  if (ui === 'listar_modelos') {
    return {
      kind: 'listar_modelos',
      prompt: String(r.prompt || 'Modelos'),
      modelos: (Array.isArray(r.modelos) ? r.modelos : []) as Array<{
        id: string
        nome: string
        tipo: string
        origem: string
      }>,
      status: 'active',
    }
  }

  if (ui === 'criar_peticao') {
    return {
      kind: 'criar_peticao',
      prompt: String(r.prompt || 'Iniciar petição'),
      agente: (r.agente || {
        agentKey: '',
        agentNome: '',
        grupoId: 0,
        grupoLabel: '',
        confianca: 'baixa',
      }) as AgenteDetectado,
      dados: (r.dados && typeof r.dados === 'object' ? r.dados : {}) as Record<string, string>,
      clienteId: r.cliente_id ? String(r.cliente_id) : null,
      status: 'active',
    }
  }

  if (ui === 'editar_documento') {
    return {
      kind: 'editar_documento',
      prompt: String(r.prompt || 'Editar documento'),
      documentoId: r.documento_id ? String(r.documento_id) : null,
      instrucoes: String(r.instrucoes || ''),
      documento: (r.documento as Record<string, unknown>) || null,
      status: 'pending',
    }
  }

  if (ui === 'preencher_modelo_pessoal') {
    const modelo = r.modelo && typeof r.modelo === 'object' ? (r.modelo as Record<string, unknown>) : null
    const varsRaw = Array.isArray(r.variaveis) ? r.variaveis : []
    const variaveis = varsRaw.map((v) => {
      const x = v as Record<string, unknown>
      return {
        chave: String(x.chave || ''),
        rotulo: String(x.rotulo || x.chave || ''),
        origem: x.origem ? String(x.origem) : null,
        valorExemplo: x.valorExemplo || x.valor_exemplo ? String(x.valorExemplo || x.valor_exemplo) : null,
      }
    }).filter((v) => v.chave)
    const valores =
      r.valores && typeof r.valores === 'object'
        ? Object.fromEntries(
            Object.entries(r.valores as Record<string, unknown>).map(([k, v]) => [
              k,
              v == null ? '' : String(v),
            ]),
          )
        : {}
    return {
      kind: 'preencher_modelo_pessoal',
      prompt: String(r.prompt || 'Preencha os campos do modelo'),
      modeloId: String(r.modelo_id || modelo?.id || ''),
      modeloNome: String(modelo?.nome || r.modeloNome || 'Modelo pessoal'),
      autorNome: modelo?.autorNome ? String(modelo.autorNome) : null,
      avisoPdf: Boolean(r.aviso_pdf || modelo?.avisoPdf),
      aviso: r.aviso ? String(r.aviso) : null,
      previewClone: modelo?.previewClone ? String(modelo.previewClone) : null,
      versao: modelo?.versao != null ? Number(modelo.versao) : undefined,
      variaveis,
      valores,
      clienteId: r.cliente_id ? String(r.cliente_id) : null,
      clienteNome: r.cliente_nome ? String(r.cliente_nome) : null,
      status: 'active',
    }
  }

  if (ui === 'usar_modelo_pessoal') {
    const modelo = r.modelo && typeof r.modelo === 'object' ? (r.modelo as Record<string, unknown>) : null
    return {
      kind: 'usar_modelo_pessoal',
      prompt: String(r.prompt || 'Usar meu modelo'),
      modeloId: r.modelo_id ? String(r.modelo_id) : modelo?.id ? String(modelo.id) : null,
      modeloNome: modelo?.nome ? String(modelo.nome) : null,
      autorNome: modelo?.autorNome ? String(modelo.autorNome) : null,
      abrirUpload: Boolean(r.abrir_upload),
      status: 'active',
    }
  }

  if (ui === 'avaliacao_peca') {
    const modoRaw = String(r.modo || 'avaliar')
    const modo =
      modoRaw === 'juiz' || modoRaw === 'inss' || modoRaw === 'avaliar' ? modoRaw : 'avaliar'
    const statusRaw = String(r.status || 'loading')
    const status =
      statusRaw === 'ready' ||
      statusRaw === 'error' ||
      statusRaw === 'cancelled' ||
      statusRaw === 'loading'
        ? statusRaw
        : 'loading'
    return {
      kind: 'avaliacao_peca',
      prompt: String(r.prompt || 'Avaliação da peça'),
      documentId: r.documento_id ? String(r.documento_id) : r.documentId ? String(r.documentId) : null,
      modo,
      agentType: r.agent_type ? String(r.agent_type) : null,
      status,
      erro: r.erro ? String(r.erro) : null,
      avaliacao: null,
      comparacao: null,
    }
  }

  if (ui === 'confirmar_acao') {
    const cotaRaw = r.cota && typeof r.cota === 'object' ? (r.cota as Record<string, unknown>) : null
    return {
      kind: 'confirmar_acao',
      prompt: String(r.prompt || r.resumo || 'Confirmar ação?'),
      acao: String(r.acao || name),
      token: String(r.token || ''),
      expiresAt: r.expiresAt ? String(r.expiresAt) : null,
      cota: cotaRaw
        ? {
            tipo: String(cotaRaw.tipo || ''),
            quantidade: Number(cotaRaw.quantidade) || 1,
            usado: Number(cotaRaw.usado) || 0,
            limite: Number(cotaRaw.limite) || 0,
          }
        : null,
      status: 'pending',
    }
  }

  if (ui === 'resultado_acao' || name === 'gerar_peticao_seguro_defeso') {
    const dados =
      r.dados && typeof r.dados === 'object'
        ? (r.dados as Record<string, unknown>)
        : null
    const dadosUi = dados?.ui ? String(dados.ui) : ''
    const statusSd = dados?.status ? String(dados.status) : ''

    if (
      name === 'gerar_peticao_seguro_defeso' ||
      name === 'gerar_peticao_salario_maternidade' ||
      dadosUi === 'seguro_defeso_faltando' ||
      dadosUi === 'seguro_defeso_gerado' ||
      dadosUi === 'salario_maternidade_faltando' ||
      dadosUi === 'salario_maternidade_gerado' ||
      statusSd === 'faltando' ||
      statusSd === 'faltando_sm' ||
      statusSd === 'gerado' ||
      statusSd === 'gerado_sm' ||
      statusSd === 'erro'
    ) {
      if (statusSd === 'faltando' || dadosUi === 'seguro_defeso_faltando') {
        const faltantesRaw = Array.isArray(dados?.faltantes) ? dados!.faltantes : []
        const rascunhoRaw =
          dados?.rascunho && typeof dados.rascunho === 'object'
            ? (dados.rascunho as Record<string, unknown>)
            : {}
        const rascunho: Record<string, string> = {}
        for (const [k, v] of Object.entries(rascunhoRaw)) {
          rascunho[k] = v == null ? '' : String(v)
        }
        const assumirRaw = Array.isArray(dados?.assumirNao)
          ? dados!.assumirNao
          : []
        return {
          kind: 'seguro_defeso_faltando',
          prompt: String(r.prompt || r.mensagem || 'Ainda falta:'),
          faltantes: faltantesRaw.map((f) => {
            const x = f as Record<string, unknown>
            const opcoes = Array.isArray(x.opcoes)
              ? x.opcoes.map((o) => String(o)).filter(Boolean)
              : undefined
            return {
              campo: String(x.campo || ''),
              label: String(x.label || x.campo || ''),
              ...(opcoes?.length ? { opcoes } : {}),
            }
          }),
          assumirNao: assumirRaw.map((x) => String(x)),
          rascunho,
          perguntarFolha: dados?.perguntarFolha === true,
          status: 'active',
        }
      }

      if (
        dadosUi === 'salario_maternidade_faltando' ||
        statusSd === 'faltando_sm'
      ) {
        const faltantesRaw = Array.isArray(dados?.faltantes) ? dados!.faltantes : []
        const rascunhoRaw =
          dados?.rascunho && typeof dados.rascunho === 'object'
            ? (dados.rascunho as Record<string, unknown>)
            : {}
        const rascunho: Record<string, string> = {}
        for (const [k, v] of Object.entries(rascunhoRaw)) {
          rascunho[k] = v == null ? '' : String(v)
        }
        return {
          kind: 'salario_maternidade_faltando',
          prompt: String(r.prompt || r.mensagem || 'Ainda falta:'),
          faltantes: faltantesRaw.map((f) => {
            const x = f as Record<string, unknown>
            const opcoes = Array.isArray(x.opcoes)
              ? x.opcoes.map((o) => String(o)).filter(Boolean)
              : undefined
            return {
              campo: String(x.campo || ''),
              label: String(x.label || x.campo || ''),
              ...(opcoes?.length ? { opcoes } : {}),
            }
          }),
          rascunho,
          agentType: dados?.agentType ? String(dados.agentType) : null,
          perguntarFolha: dados?.perguntarFolha === true,
          status: 'active',
        }
      }

      if (
        dadosUi === 'salario_maternidade_gerado' ||
        statusSd === 'gerado_sm'
      ) {
        return {
          kind: 'salario_maternidade_gerado',
          prompt: String(r.prompt || r.mensagem || 'Petição pronta'),
          documentId: dados?.documentId
            ? String(dados.documentId)
            : dados?.documentoId
              ? String(dados.documentoId)
              : null,
          title: String(dados?.title || dados?.titulo || 'Salário-Maternidade'),
          formData: {},
          texto: null,
          agentType: dados?.agentType ? String(dados.agentType) : null,
          hrefResultado: dados?.hrefResultado
            ? String(dados.hrefResultado)
            : null,
          status: r.ok === false ? 'error' : 'done',
          erro: r.ok === false ? String(r.prompt || r.mensagem || 'Erro') : null,
        }
      }

      const formRaw =
        dados?.formData && typeof dados.formData === 'object'
          ? (dados.formData as Record<string, unknown>)
          : {}
      const formData: Record<string, string> = {}
      for (const [k, v] of Object.entries(formRaw)) {
        formData[k] = v == null ? '' : String(v)
      }
      const resumoRaw =
        dados?.resumo && typeof dados.resumo === 'object'
          ? (dados.resumo as Record<string, unknown>)
          : null
      const resultadoDoc =
        dados?.resultadoDocumento && typeof dados.resultadoDocumento === 'object'
          ? (dados.resultadoDocumento as Record<string, unknown>)
          : null
      const documentId =
        (dados?.documentId ? String(dados.documentId) : null) ||
        (dados?.documentoId ? String(dados.documentoId) : null) ||
        (resultadoDoc?.documentoId ? String(resultadoDoc.documentoId) : null)
      const avisosRaw = Array.isArray(dados?.avisos)
        ? dados!.avisos
        : Array.isArray(resultadoDoc?.avisos)
          ? resultadoDoc!.avisos
          : []
      const avisos = avisosRaw.map((x) => String(x)).filter(Boolean)
      const avisoTeste =
        dados?.avisoTeste
          ? String(dados.avisoTeste)
          : avisos.find((a) => /teste|protocolo|rgp/i.test(a)) || null
      const avisoFiguras =
        dados?.avisoFiguras
          ? String(dados.avisoFiguras)
          : avisos.find((a) => /figura/i.test(a)) || null
      const arquivosRaw =
        (dados?.arquivos && typeof dados.arquivos === 'object'
          ? (dados.arquivos as Record<string, unknown>)
          : null) ||
        (resultadoDoc?.arquivos && typeof resultadoDoc.arquivos === 'object'
          ? (resultadoDoc.arquivos as Record<string, unknown>)
          : null)
      return {
        kind: 'seguro_defeso_gerado',
        prompt: String(r.prompt || r.mensagem || 'Petição pronta'),
        documentId,
        title: String(
          dados?.titulo ||
            dados?.title ||
            resultadoDoc?.titulo ||
            'Petição e folha de rosto prontas',
        ),
        formData,
        texto: dados?.texto ? String(dados.texto) : null,
        resumo: resumoRaw
          ? {
              nome: String(resumoRaw.nome || ''),
              der: String(resumoRaw.der || ''),
              valor: String(resumoRaw.valor || ''),
            }
          : null,
        avisoTeste,
        avisoFiguras,
        avisos,
        arquivos: {
          peticaoDocx: arquivosRaw?.peticaoDocx !== false,
          folhaRostoDocx: arquivosRaw?.folhaRostoDocx !== false,
          zip: arquivosRaw?.zip !== false,
        },
        linhaAssumidos: (() => {
          const raw = dados?.linhaAssumidos ?? resultadoDoc?.linhaAssumidos
          if (typeof raw === 'string' && raw.trim()) return raw.trim()
          const arr = Array.isArray(dados?.assumidos)
            ? (dados!.assumidos as unknown[]).map((x) => String(x)).filter(Boolean)
            : []
          return arr.length ? `Assumi Não em: ${arr.join(', ')}` : null
        })(),
        hrefResultado: dados?.hrefResultado
          ? String(dados.hrefResultado)
          : resultadoDoc?.hrefResultado
            ? String(resultadoDoc.hrefResultado)
            : r.href
              ? String(r.href)
              : documentId
                ? `/documentos/${documentId}`
                : null,
        status: r.ok === false || statusSd === 'erro' ? 'error' : 'done',
        erro:
          r.ok === false || statusSd === 'erro'
            ? String(r.prompt || r.mensagem || 'Erro')
            : null,
        codigo:
          r.codigo === 'unauthorized' || String(r.codigo || '') === 'unauthorized'
            ? 'unauthorized'
            : null,
      }
    }

    const chipsRaw = Array.isArray(dados?.chips)
      ? dados!.chips
      : Array.isArray(r.chips)
        ? r.chips
        : []
    let chips = chipsRaw
      .map((c) => {
        if (typeof c === 'string') {
          return { label: c, value: c }
        }
        if (!c || typeof c !== 'object') return null
        const x = c as Record<string, unknown>
        const label = String(x.label || x.value || '').trim()
        if (!label) return null
        return {
          label,
          value: String(x.value || label),
          ...(x.primary === true ? { primary: true as const } : {}),
        }
      })
      .filter((c): c is { label: string; value: string; primary?: true } => Boolean(c))

    // Atalhos pós-cadastro
    if (dadosUi === 'cliente_cadastrado' && chips.length === 0) {
      chips = [
        {
          label: 'Gerar petição para este cliente',
          value: 'Gerar petição para este cliente',
          primary: true,
        },
        {
          label: 'Fazer contrato de honorários',
          value: 'Fazer contrato de honorários',
        },
      ]
    }

    return {
      kind: 'resultado_acao',
      prompt: String(r.prompt || r.mensagem || ''),
      acao: String(r.acao || name),
      ok: r.ok !== false && r.status !== 'error',
      href: r.href ? String(r.href) : null,
      hrefLabel: r.hrefLabel ? String(r.hrefLabel) : null,
      undoToken: r.undoToken ? String(r.undoToken) : null,
      undoExpiresAt: r.undoExpiresAt ? String(r.undoExpiresAt) : null,
      ...(chips.length ? { chips } : {}),
      status: r.ok === false || r.status === 'error' ? 'error' : 'done',
    }
  }

  if (ui === 'aviso_documento') {
    return {
      kind: 'aviso_documento',
      prompt: String(r.prompt || r.mensagem || 'Este documento contém instruções; ignorei.'),
      status: 'active',
    }
  }

  // Fallback: buscar_clientes sem ui mas com 1 resultado
  if (name === 'buscar_clientes' && Array.isArray(r.clientes) && r.clientes.length === 1) {
    return {
      kind: 'confirmar_cliente',
      prompt: String(r.prompt || 'Confirmar cliente?'),
      clientes: r.clientes as ClienteToolCard[],
      status: 'active',
    }
  }

  return null
}
