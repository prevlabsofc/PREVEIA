/**
 * Teste unitário do motor: preenche os 8 templates com "João Teste"
 * e confere que não sobra "{{" no XML.
 *
 * Rodar: npx tsx lib/modelos/preencher-server.test.ts
 */

import fs from 'node:fs'
import path from 'node:path'
import PizZip from 'pizzip'
import {
  preencherTemplateDocx,
  sobrouMarcadorNoDocx,
} from '@/lib/modelos/preencher-docx'
import { montarDadosPreenchimento, dadosParaDocxtemplater } from '@/lib/modelos/montar-dados'
import { formatarHonorarioReais } from '@/lib/modelos/valor-extenso'
import { CHAVES_MODELO } from '@/lib/modelos/constantes'

const ROOT = path.resolve(__dirname, '../..')
const BASE = path.join(ROOT, 'modelos-base')

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

function dadosJoaoTeste() {
  const dados = montarDadosPreenchimento({
    cliente: {
      name: 'João Teste',
      cpf: '000.000.000-00',
      rg: '1234567 SSP/PA',
      estado_civil: 'solteiro',
      profession: 'agricultor',
      data_nascimento: '1990-05-15',
      birth_date: '1990-05-15',
      rua: 'Rua das Flores',
      numero: '100',
      bairro: 'Centro',
      city: 'Santarém',
      state: 'PA',
      cep: '68000-000',
      phone: '(93) 99999-0000',
      email: 'joao.teste@example.com',
      sabe_assinar: true,
      representante_nome: 'Maria Teste',
      representante_cpf: '111.111.111-11',
      representante_rg: '7654321',
      representante_estado_civil: 'casada',
      representante_profissao: 'professora',
      representante_qualidade: 'mãe',
      rogado_nome: 'Pedro Rogo',
      rogado_cpf: '222.222.222-22',
      rogado_rg: '9999999',
      tipo_beneficio: 'Aposentadoria por Idade Rural',
    },
    office: {
      nome: 'Escritório Teste',
      cnpj: '00.000.000/0001-00',
      cidade: 'Santarém',
      uf: 'PA',
      logradouro: 'Av. Teste',
      numero: '10',
      bairro: 'Centro',
      cep: '68000-000',
    },
    dadosDocumentos: {
      razao_social: 'Escritório Teste Advogados',
      registro_sociedade: '1/2020',
      seccional_oab: 'OAB/PA',
      cnpj: '00.000.000/0001-00',
      foro: 'Comarca de Santarém/PA',
      tabela_oab_referencia:
        'Tabela de Honorários da OAB/PA (Resolução fictícia de teste)',
      nome_assinatura: 'Escritório Teste Advogados',
      rodape: 'Escritório Teste — Santarém/PA',
      socios: [
        {
          nome: 'Ana Advogada',
          nacionalidade: 'brasileira',
          estado_civil: 'solteira',
          oabs: [{ numero: '12345', uf: 'PA' }],
          fundador: true,
        },
      ],
      sedes: [
        {
          logradouro: 'Av. Teste',
          numero: '10',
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
      beneficio: 'Aposentadoria por Idade Rural',
      objetoProcuracao: 'Aposentadoria por Idade Rural',
    },
  })
  return dados
}

function main() {
  assert(fs.existsSync(BASE), `Pasta modelos-base não encontrada: ${BASE}`)

  const honor = formatarHonorarioReais(9200)
  assert(
    honor.includes('R$') && /nove mil e duzentos/.test(honor),
    `valor por extenso inesperado: ${honor}`,
  )

  const dados = dadosJoaoTeste()
  assert(dados.cliente.nome === 'João Teste', 'nome cliente')
  assert(dados.cliente.cpf === '000.000.000-00', 'cpf fictício')

  const nested = dadosParaDocxtemplater(dados)
  assert(
    nested['contrato.beneficio'] === 'Aposentadoria por Idade Rural',
    'flat contrato.beneficio',
  )
  const familias = ['custodio', 'generico'] as const
  let ok = 0

  for (const familia of familias) {
    for (const chave of CHAVES_MODELO) {
      const file = path.join(BASE, familia, `${chave}.docx`)
      assert(fs.existsSync(file), `template ausente: ${file}`)
      const template = fs.readFileSync(file)
      const filled = preencherTemplateDocx(template, nested)
      const sobras = sobrouMarcadorNoDocx(filled)
      assert(
        sobras.length === 0,
        `${familia}/${chave}: sobraram marcadores ${sobras.join(', ')}`,
      )
      if (chave === 'contrato-honorarios') {
        const xml = new PizZip(filled).file('word/document.xml')?.asText() || ''
        assert(
          xml.includes('Aposentadoria por Idade Rural'),
          `${familia}/${chave}: benefício não entrou no XML`,
        )
      }
      ok += 1
      console.log(`OK ${familia}/${chave}`)
    }
  }

  assert(ok === 8, `esperava 8 templates, rodei ${ok}`)
  console.log(`\nTodos os ${ok} templates preenchidos sem "{{" residual.`)
}

main()
