import { sanitizarConteudoMemoria } from '@/lib/ia/memoria'
import { documentoEstaAssinado } from '@/lib/lgpd/exclusao'
import { categorizarDocumentoSensivel } from '@/lib/lgpd/categorias'
import { precisaReaceitarTermos } from '@/lib/lgpd/termos-cliente'
import { TERMOS_VERSAO_ATUAL } from '@/lib/lgpd/constantes'
import { AUDITORIA_LGPD_ITENS } from '@/lib/lgpd/auditoria-status'

/** Dados 100% fictícios. */
const FICTICIO = {
  nome: 'Joana da Silva Teste',
  cpf: '529.982.247-25',
  nb: 'NB 1234567890',
  email: 'joana.teste@example.com',
  endereco: 'Rua das Palmeiras Ficticias 100',
}

export function rodarTestesLgpd2(): string[] {
  const falhas: string[] = []

  const mem = sanitizarConteudoMemoria(
    `Estilo objetivo. Cliente ${FICTICIO.nome}, ${FICTICIO.cpf}, ${FICTICIO.nb}, ${FICTICIO.email}, ${FICTICIO.endereco}. Súmula 149 do STJ.`,
  )
  if (mem.includes('529')) falhas.push('memória ainda contém CPF fictício')
  if (/Joana da Silva/i.test(mem)) falhas.push('memória ainda contém nome fictício')
  if (/1234567890/.test(mem)) falhas.push('memória ainda contém NB fictício')
  if (/joana\.teste@/i.test(mem)) falhas.push('memória ainda contém e-mail fictício')
  if (/Palmeiras/i.test(mem)) falhas.push('memória ainda contém endereço fictício')
  if (!/S[uú]mula 149/i.test(mem)) falhas.push('memória removeu citação jurídica')

  if (!documentoEstaAssinado({ status: 'assinado' })) {
    falhas.push('documento assinado deveria ser preservado')
  }
  if (documentoEstaAssinado({ status: 'rascunho' })) {
    falhas.push('rascunho não deveria contar como assinado')
  }

  if (categorizarDocumentoSensivel({ titulo: 'CNIS Joana' }) !== 'cnis') {
    falhas.push('CNIS deveria ser categoria cnis')
  }
  if (categorizarDocumentoSensivel({ titulo: 'Laudo médico' }) !== 'laudo') {
    falhas.push('laudo deveria ser categoria laudo')
  }
  if (categorizarDocumentoSensivel({ titulo: 'Petição inicial' })) {
    falhas.push('petição genérica não deveria logar como sensível')
  }

  if (!precisaReaceitarTermos(null, TERMOS_VERSAO_ATUAL)) {
    falhas.push('sem versão aceita deve reaceitar')
  }
  if (precisaReaceitarTermos(TERMOS_VERSAO_ATUAL, TERMOS_VERSAO_ATUAL)) {
    falhas.push('versão igual não deve reaceitar')
  }
  if (!precisaReaceitarTermos('2026-01-01', TERMOS_VERSAO_ATUAL)) {
    falhas.push('versão antiga deve reaceitar')
  }

  if (AUDITORIA_LGPD_ITENS.length !== 15) {
    falhas.push('auditoria deve ter 15 itens')
  }

  return falhas
}
