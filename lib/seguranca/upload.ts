/**
 * Validação de upload: magic bytes, tamanho, nome sanitizado (SEC-2).
 */

import { UPLOAD_MAX_BYTES_ABSOLUTO } from '@/lib/seguranca/constantes'

const EXT_BLOQUEADAS = new Set([
  'exe',
  'bat',
  'cmd',
  'com',
  'msi',
  'scr',
  'ps1',
  'vbs',
  'js',
  'jse',
  'wsf',
  'wsh',
  'jar',
  'dll',
  'sh',
  'bash',
  'php',
  'asp',
  'aspx',
  'jsp',
  'cgi',
  'html',
  'htm',
  'shtml',
  'svg',
  'xhtml',
])

type Assinatura = {
  mime: string
  ext: string[]
  /** offset + bytes */
  magic: Array<{ offset: number; bytes: number[] }>
}

const ASSINATURAS: Assinatura[] = [
  {
    mime: 'application/pdf',
    ext: ['pdf'],
    magic: [{ offset: 0, bytes: [0x25, 0x50, 0x44, 0x46] }], // %PDF
  },
  {
    mime: 'image/jpeg',
    ext: ['jpg', 'jpeg'],
    magic: [{ offset: 0, bytes: [0xff, 0xd8, 0xff] }],
  },
  {
    mime: 'image/png',
    ext: ['png'],
    magic: [{ offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47] }],
  },
  {
    mime: 'image/webp',
    ext: ['webp'],
    magic: [
      { offset: 0, bytes: [0x52, 0x49, 0x46, 0x46] }, // RIFF
      { offset: 8, bytes: [0x57, 0x45, 0x42, 0x50] }, // WEBP
    ],
  },
  {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ext: ['docx', 'dotx'],
    magic: [{ offset: 0, bytes: [0x50, 0x4b, 0x03, 0x04] }], // ZIP/OOXML
  },
  {
    mime: 'application/msword',
    ext: ['doc'],
    magic: [{ offset: 0, bytes: [0xd0, 0xcf, 0x11, 0xe0] }],
  },
]

function matchMagic(buf: Uint8Array, sig: Assinatura): boolean {
  return sig.magic.every(({ offset, bytes }) => {
    if (buf.length < offset + bytes.length) return false
    return bytes.every((b, i) => buf[offset + i] === b)
  })
}

/** Detecta se SVG contém script / event handlers perigosos. */
export function svgContemScript(conteudo: string): boolean {
  return /<script[\s>]/i.test(conteudo) || /\bon\w+\s*=/i.test(conteudo)
}

export function sanitizarNomeArquivo(nome: string): string {
  const base = String(nome || 'arquivo')
    .normalize('NFKD')
    .replace(/[^\w.\-()+ ]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120)
  const limpo = base.replace(/^\.+/, '') || 'arquivo'
  const partes = limpo.split('.')
  if (partes.length >= 2) {
    const ext = partes.pop()!.toLowerCase()
    if (EXT_BLOQUEADAS.has(ext)) {
      return `${partes.join('_').slice(0, 80)}.bin`
    }
    return `${partes.join('_').slice(0, 80)}.${ext}`
  }
  return limpo.slice(0, 100)
}

export function extensaoArquivo(nome: string): string {
  const m = String(nome || '')
    .toLowerCase()
    .match(/\.([a-z0-9]+)$/)
  return m?.[1] || ''
}

export type ValidacaoUpload =
  | {
      ok: true
      mimeDetectado: string
      nomeSanitizado: string
      tamanho: number
    }
  | { ok: false; codigo: string; message: string }

/**
 * Valida buffer + nome. Bloqueia executáveis/HTML/SVG com script.
 */
export function validarUploadBuffer(opts: {
  buffer: Uint8Array | ArrayBuffer
  nome: string
  mimeDeclarado?: string
  maxBytes?: number
  mimesPermitidos?: string[]
}): ValidacaoUpload {
  const buf =
    opts.buffer instanceof Uint8Array
      ? opts.buffer
      : new Uint8Array(opts.buffer)
  const max = opts.maxBytes ?? UPLOAD_MAX_BYTES_ABSOLUTO
  const nomeSanitizado = sanitizarNomeArquivo(opts.nome)
  const ext = extensaoArquivo(opts.nome)

  if (buf.byteLength <= 0) {
    return { ok: false, codigo: 'vazio', message: 'Arquivo vazio.' }
  }
  if (buf.byteLength > max) {
    return {
      ok: false,
      codigo: 'tamanho',
      message: `Arquivo excede o limite de ${Math.round(max / (1024 * 1024))} MB.`,
    }
  }
  if (EXT_BLOQUEADAS.has(ext)) {
    return {
      ok: false,
      codigo: 'tipo_bloqueado',
      message: 'Tipo de arquivo não permitido.',
    }
  }

  // SVG: só texto — bloquear se tiver script
  if (ext === 'svg' || (opts.mimeDeclarado || '').includes('svg')) {
    const texto = new TextDecoder('utf-8', { fatal: false }).decode(
      buf.slice(0, Math.min(buf.length, 200_000)),
    )
    if (svgContemScript(texto)) {
      return {
        ok: false,
        codigo: 'svg_script',
        message: 'SVG com script não é permitido.',
      }
    }
    return {
      ok: false,
      codigo: 'tipo_bloqueado',
      message: 'Upload de SVG não é permitido.',
    }
  }

  let mimeDetectado = ''
  for (const sig of ASSINATURAS) {
    if (matchMagic(buf, sig)) {
      mimeDetectado = sig.mime
      // Extensão deve bater com a família (exceto heic sem magic fácil)
      if (sig.ext.length && ext && !sig.ext.includes(ext)) {
        // DOCX zip também é zip genérico — aceitar se mime declarado ok
        if (!(sig.mime.includes('wordprocessingml') && ext === 'docx')) {
          // permite jpg/jpeg
          if (!(sig.ext.includes('jpg') && (ext === 'jpg' || ext === 'jpeg'))) {
            return {
              ok: false,
              codigo: 'extensao_incompativel',
              message: 'Extensão não corresponde ao conteúdo do arquivo.',
            }
          }
        }
      }
      break
    }
  }

  // HEIC/HEIF: magic variável — aceitar por extensão se declarado image/*
  if (!mimeDetectado && ['heic', 'heif'].includes(ext)) {
    mimeDetectado = 'image/heic'
  }

  if (!mimeDetectado) {
    return {
      ok: false,
      codigo: 'magic_desconhecido',
      message: 'Não foi possível identificar o tipo real do arquivo.',
    }
  }

  if (
    opts.mimesPermitidos &&
    opts.mimesPermitidos.length > 0 &&
    !opts.mimesPermitidos.some(
      (m) =>
        mimeDetectado === m ||
        (m.endsWith('/*') && mimeDetectado.startsWith(m.slice(0, -1))),
    )
  ) {
    return {
      ok: false,
      codigo: 'tipo_nao_permitido',
      message: 'Tipo de arquivo não permitido neste envio.',
    }
  }

  return {
    ok: true,
    mimeDetectado,
    nomeSanitizado,
    tamanho: buf.byteLength,
  }
}
