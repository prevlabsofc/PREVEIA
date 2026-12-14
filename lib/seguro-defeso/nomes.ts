/**
 * Nomes de documento/arquivo Seguro-Defeso (browser-safe).
 */

function slugClienteArquivo(nomeCliente: string): string {
  return (
    String(nomeCliente || 'Cliente')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 60) || 'Cliente'
  )
}

/** Título exibido / Meus documentos: "Petição Seguro-Defeso — <cliente>" */
export function tituloDocumentoSeguroDefeso(nomeCliente: string): string {
  const nome = String(nomeCliente || '').trim() || 'Cliente'
  return `Petição Seguro-Defeso — ${nome}`
}

/** Download petição: Peticao_Seguro-Defeso_<cliente>.docx */
export function nomeArquivoPeticaoInicial(nomeCliente: string): string {
  return `Peticao_Seguro-Defeso_${slugClienteArquivo(nomeCliente)}.docx`
}

/** Download folha: Folha_de_Rosto_<cliente>.docx */
export function nomeArquivoFolhaRosto(nomeCliente: string): string {
  return `Folha_de_Rosto_${slugClienteArquivo(nomeCliente)}.docx`
}
