/** Validação / máscaras de checkout (CPF/CNPJ, cartão, telefone). */

export function soDigitos(v: string): string {
  return String(v || '').replace(/\D/g, '')
}

export function validarCpf(cpfRaw: string): boolean {
  const cpf = soDigitos(cpfRaw)
  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false
  let s = 0
  for (let i = 0; i < 9; i++) s += Number(cpf[i]) * (10 - i)
  let d = (s * 10) % 11
  if (d === 10) d = 0
  if (d !== Number(cpf[9])) return false
  s = 0
  for (let i = 0; i < 10; i++) s += Number(cpf[i]) * (11 - i)
  d = (s * 10) % 11
  if (d === 10) d = 0
  return d === Number(cpf[10])
}

export function validarCnpj(cnpjRaw: string): boolean {
  const cnpj = soDigitos(cnpjRaw)
  if (cnpj.length !== 14 || /^(\d)\1+$/.test(cnpj)) return false
  const calc = (base: string, pesos: number[]) => {
    let s = 0
    for (let i = 0; i < pesos.length; i++) s += Number(base[i]) * pesos[i]
    const r = s % 11
    return r < 2 ? 0 : 11 - r
  }
  const p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const p2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const d1 = calc(cnpj, p1)
  const d2 = calc(cnpj, p2)
  return d1 === Number(cnpj[12]) && d2 === Number(cnpj[13])
}

export function validarCpfCnpj(v: string): boolean {
  const d = soDigitos(v)
  if (d.length <= 11) return validarCpf(d)
  return validarCnpj(d)
}

export function mascararCpfCnpj(v: string): string {
  const d = soDigitos(v).slice(0, 14)
  if (d.length <= 11) {
    return d
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
  }
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
}

export function mascararCelular(v: string): string {
  const d = soDigitos(v).slice(0, 11)
  if (d.length <= 10) {
    return d
      .replace(/(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4})(\d)/, '$1-$2')
  }
  return d
    .replace(/(\d{2})(\d)/, '($1) $2')
    .replace(/(\d{5})(\d)/, '$1-$2')
}

export function mascararCartao(v: string): string {
  const d = soDigitos(v).slice(0, 16)
  return d.replace(/(\d{4})(?=\d)/g, '$1 ').trim()
}

export function mascararValidade(v: string): string {
  const d = soDigitos(v).slice(0, 4)
  if (d.length <= 2) return d
  return `${d.slice(0, 2)}/${d.slice(2)}`
}

export function validarEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())
}
