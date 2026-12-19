/**
 * Testa Docs Rápidos (contrato + procurações) pelo mesmo caminho de arquivo do app:
 * carrega modelos-base/{familia}/{chave}.docx, preenche com cliente fictício e gera .docx.
 *
 * Uso: npx tsx scripts/test-docs-rapidos.ts
 */

import fs from 'node:fs'
import path from 'node:path'
import { docxParaHtml } from '../lib/editor/docx-io'
import {
  dadosParaDocxtemplater,
  montarDadosPreenchimento,
} from '../lib/modelos/montar-dados'
import {
  preencherTemplateDocx,
  sobrouMarcadorNoDocx,
} from '../lib/modelos/preencher-docx'
import { CHAVES_MODELO } from '../lib/modelos/constantes'

const ROOT = path.resolve(__dirname, '..')
const BASE = path.join(ROOT, 'modelos-base')

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

function clienteFicticio() {
  return montarDadosPreenchimento({
    cliente: {
      name: 'Celia Maria Fernandes',
      cpf: '123.456.789-00',
      rg: '1234567 SSP/PA',
      estado_civil: 'casada',
      profession: 'do lar',
      data_nascimento: '1985-03-20',
      rua: 'Rua das Acácias',
      numero: '50',
      bairro: 'Centro',
      city: 'Santarém',
      state: 'PA',
      cep: '68000-100',
      phone: '(93) 98888-7777',
      sabe_assinar: true,
      representante_nome: 'João Representante',
      representante_cpf: '111.222.333-44',
      representante_rg: '7654321',
      representante_estado_civil: 'casado',
      representante_profissao: 'comerciante',
      representante_qualidade: 'pai',
      rogado_nome: 'Pedro Rogo',
      rogado_cpf: '222.333.444-55',
      rogado_rg: '9998887',
      tipo_beneficio: 'Salário-Maternidade',
    },
    office: {
      nome: 'Custódio Advogados',
      cnpj: '26.591.251/0001-81',
      cidade: 'Santarém',
      uf: 'PA',
    },
    dadosDocumentos: {
      razao_social: 'Custódio Advogados',
      seccional_oab: 'OAB/PA',
      cnpj: '26.591.251/0001-81',
      foro: 'Comarca de Santarém/PA',
      nome_assinatura: 'Custódio Advogados',
      rodape: 'Custódio Advogados — Santarém/PA',
      socios: [
        {
          nome: 'Fernando Custódio',
          nacionalidade: 'brasileiro',
          estado_civil: 'casado',
          oabs: [{ numero: '10000', uf: 'PA' }],
          fundador: true,
        },
      ],
      sedes: [
        {
          logradouro: 'Av. Central',
          numero: '100',
          bairro: 'Centro',
          cidade: 'Santarém',
          uf: 'PA',
          cep: '68000-000',
          principal: true,
        },
      ],
      testemunha1: { nome: 'Testemunha Um', cpf: '333.333.333-33' },
      testemunha2: { nome: 'Testemunha Dois', cpf: '444.444.444-44' },
      honorarios: {
        min_adm_aposentadorias: 5000,
        min_adm_auxilio_acidente: 3000,
        min_adm_bit: 3000,
        min_adm_inclusao: 2500,
        min_adm_ppb: 2000,
        min_adm_reclusao: 2500,
        min_adm_sm_especial: 2000,
        min_jud_aposentadorias: 8000,
        min_jud_auxilio_acidente: 5000,
        min_jud_bit: 5000,
        min_jud_inclusao: 4000,
        min_jud_reclusao: 4000,
        min_jud_sm_especial: 3500,
        min_sm_diversos: 3000,
        inicial_desconto_indevido: 9200,
      },
    },
    overrides: {
      beneficio: 'Salário-Maternidade',
      objetoProcuracao: 'Salário-Maternidade',
    },
  })
}

async function main() {
  assert(fs.existsSync(BASE), `Pasta modelos-base ausente: ${BASE}`)
  const dados = dadosParaDocxtemplater(clienteFicticio())
  const familias = ['custodio', 'generico'] as const
  let ok = 0

  for (const familia of familias) {
    for (const chave of CHAVES_MODELO) {
      const file = path.join(BASE, familia, `${chave}.docx`)
      assert(fs.existsSync(file), `template ausente: ${file}`)
      const template = fs.readFileSync(file)
      const filled = preencherTemplateDocx(template, dados)
      const sobras = sobrouMarcadorNoDocx(filled)
      assert(
        sobras.length === 0,
        `${familia}/${chave}: sobraram ${sobras.join(', ')}`,
      )

      // Mesmo caminho do app (Editor / Gerar e abrir): mammoth no Node com buffer.
      const u8 = new Uint8Array(filled)
      const ab = u8.buffer.slice(
        u8.byteOffset,
        u8.byteOffset + u8.byteLength,
      ) as ArrayBuffer
      const { html } = await docxParaHtml(ab)
      assert(html.includes('<p'), `${familia}/${chave}: HTML vazio do mammoth`)
      assert(
        !/could not find file/i.test(html),
        `${familia}/${chave}: erro mammoth no HTML`,
      )

      ok += 1
      console.log(`OK ${familia}/${chave} (${filled.length} bytes, html ${html.length})`)
    }
  }

  // Declarações: sem seed padrão — só registra ausência (não falha o suite).
  const decl = path.join(BASE, 'custodio', 'declaracao.docx')
  if (fs.existsSync(decl)) {
    const filled = preencherTemplateDocx(fs.readFileSync(decl), dados)
    assert(sobrouMarcadorNoDocx(filled).length === 0, 'declaracao: marcadores')
    console.log('OK custodio/declaracao')
    ok += 1
  } else {
    console.log('SKIP declaração (sem arquivo seed em modelos-base)')
  }

  assert(ok >= 8, `esperava ≥8 templates, rodei ${ok}`)
  console.log(`\nDocs rápidos: ${ok} modelos preenchidos + mammoth OK.`)
}

main().catch((e) => {
  console.error('FALHA:', e instanceof Error ? e.message : e)
  process.exit(1)
})
