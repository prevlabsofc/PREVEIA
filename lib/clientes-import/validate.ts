import { cpfDigitos, cpfValido } from '@/lib/clientes-cpf'
import { buscarEnderecoViaCep } from '@/lib/viacep'
import type { LinhaImportCliente } from '@/lib/clientes-import/tipos'
import { UFS_BRASIL } from '@/lib/estados-brasil'

const UFS = new Set(UFS_BRASIL.map((u) => u.toUpperCase()))

export function validarLinhaImport(linha: LinhaImportCliente): LinhaImportCliente {
  const erros: string[] = []
  const avisos: string[] = []

  if (!linha.name.trim()) erros.push('Nome obrigatório')
  else if (linha.name.trim().split(/\s+/).length < 2) avisos.push('Informe nome e sobrenome')

  const cpf = cpfDigitos(linha.cpf)
  if (!cpf) erros.push('CPF obrigatório')
  else if (!cpfValido(cpf)) erros.push('CPF inválido')

  if (linha.state && !UFS.has(linha.state.toUpperCase())) {
    avisos.push(`UF "${linha.state}" não reconhecida`)
  }

  if (linha.cep) {
    const n = linha.cep.replace(/\D/g, '')
    if (n.length !== 8) avisos.push('CEP incompleto')
  }

  if (linha.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(linha.email)) {
    avisos.push('E-mail inválido')
  }

  return {
    ...linha,
    cpf,
    state: linha.state ? linha.state.toUpperCase().slice(0, 2) : '',
    erros,
    avisos,
    valido: erros.length === 0,
  }
}

export function validarLinhasImport(linhas: LinhaImportCliente[]): LinhaImportCliente[] {
  return linhas.map(validarLinhaImport)
}

/** Enriquece CEP via ViaCEP (cidade/UF) — em lote com limite de concorrência. */
export async function enriquecerCeps(
  linhas: LinhaImportCliente[],
  concurrency = 4,
): Promise<LinhaImportCliente[]> {
  const out = [...linhas]
  let i = 0

  async function worker() {
    while (i < out.length) {
      const idx = i++
      const linha = out[idx]
      const cep = (linha.cep || '').replace(/\D/g, '')
      if (cep.length !== 8) continue
      const end = await buscarEnderecoViaCep(cep)
      if (!end) {
        out[idx] = {
          ...linha,
          avisos: [...linha.avisos, 'CEP não encontrado no ViaCEP'],
        }
        continue
      }
      out[idx] = {
        ...linha,
        city: linha.city || end.cidade,
        state: linha.state || end.uf,
        rua: linha.rua || end.logradouro,
        bairro: linha.bairro || end.bairro,
        cep: end.cep.replace(/\D/g, ''),
        address:
          linha.address ||
          [end.logradouro, linha.numero, end.bairro].filter(Boolean).join(', '),
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()))
  return validarLinhasImport(out)
}
