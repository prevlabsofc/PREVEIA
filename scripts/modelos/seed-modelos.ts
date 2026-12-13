/**
 * Sobe os 12 .docx de modelos-base/ para o bucket privado `modelos-base`
 * e registra/atualiza linhas em conteudo_modelos_prontos.
 *
 * Usa SERVICE_ROLE — só no servidor/local. Nunca NEXT_PUBLIC_*.
 *
 * Uso:
 *   npx tsx scripts/modelos/seed-modelos.ts
 *
 * Env:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 */

import fs from 'node:fs'
import path from 'node:path'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import {
  BUCKET_MODELOS_BASE,
  CATEGORIA_POR_CHAVE,
  CHAVES_MODELO,
  CNPJ_CUSTODIO,
  TITULOS_MODELO,
  type ChaveModelo,
  cnpjSomenteDigitosLocal,
} from '../../lib/modelos/constantes'

const ROOT = path.resolve(__dirname, '../..')
const BASE = path.join(ROOT, 'modelos-base')

type AnyClient = SupabaseClient

function env(name: string): string {
  const v = process.env[name]?.trim()
  if (!v) throw new Error(`Env ausente: ${name}`)
  return v
}

async function upload(
  supabase: AnyClient,
  storagePath: string,
  filePath: string,
): Promise<number> {
  const buf = fs.readFileSync(filePath)
  const { error } = await supabase.storage
    .from(BUCKET_MODELOS_BASE)
    .upload(storagePath, buf, {
      contentType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      upsert: true,
    })
  if (error) throw new Error(`Upload ${storagePath}: ${error.message}`)
  return buf.length
}

async function acharOfficeCustodio(supabase: AnyClient): Promise<string | null> {
  const { data, error } = await supabase
    .from('offices')
    .select('id, nome, cnpj')
    .limit(500)
  if (error) {
    console.warn('Não foi possível listar offices:', error.message)
    return null
  }
  for (const row of data || []) {
    const dig = cnpjSomenteDigitosLocal(
      (row as { cnpj?: string | null }).cnpj,
    )
    const nome = String((row as { nome?: string | null }).nome || '')
    if (dig === CNPJ_CUSTODIO || /cust[oó]dio/i.test(nome)) {
      return String((row as { id: string }).id)
    }
  }
  return null
}

async function upsertModelo(
  supabase: AnyClient,
  row: Record<string, unknown>,
): Promise<void> {
  const slug = String(row.slug)
  const { data: existente } = await supabase
    .from('conteudo_modelos_prontos')
    .select('id')
    .eq('slug', slug)
    .maybeSingle()

  if (existente && (existente as { id: string }).id) {
    const { error } = await supabase
      .from('conteudo_modelos_prontos')
      .update({ ...row, updated_at: new Date().toISOString() })
      .eq('id', (existente as { id: string }).id)
    if (error) throw new Error(`Update ${slug}: ${error.message}`)
    console.log('atualizado', slug)
  } else {
    const { error } = await supabase.from('conteudo_modelos_prontos').insert(row)
    if (error) throw new Error(`Insert ${slug}: ${error.message}`)
    console.log('criado', slug)
  }
}

async function main() {
  const url = env('NEXT_PUBLIC_SUPABASE_URL')
  const key = env('SUPABASE_SERVICE_ROLE_KEY')
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  if (!fs.existsSync(BASE)) {
    throw new Error(`Pasta modelos-base não encontrada em ${BASE}`)
  }

  const officeCustodio = await acharOfficeCustodio(supabase)
  if (!officeCustodio) {
    console.warn(
      '// TODO-INTEGRACAO: escritório Custódio (CNPJ 26.591.251/0001-81) não encontrado — office_id null',
    )
  } else {
    console.log('Escritório Custódio:', officeCustodio)
  }

  for (const pasta of ['originais', 'custodio', 'generico'] as const) {
    for (const chave of CHAVES_MODELO) {
      const local = path.join(BASE, pasta, `${chave}.docx`)
      if (!fs.existsSync(local)) {
        throw new Error(`Arquivo ausente: ${local}`)
      }
      const storagePath = `${pasta}/${chave}.docx`
      const bytes = await upload(supabase, storagePath, local)
      console.log(`upload ${storagePath} (${bytes} bytes)`)
    }
  }

  for (let i = 0; i < CHAVES_MODELO.length; i++) {
    const chave = CHAVES_MODELO[i] as ChaveModelo
    const slug = `custodio-${chave}`
    const imprimir = `originais/${chave}.docx`
    const template = `custodio/${chave}.docx`
    const imprimirBytes = fs.statSync(
      path.join(BASE, 'originais', `${chave}.docx`),
    ).size
    const templateBytes = fs.statSync(
      path.join(BASE, 'custodio', `${chave}.docx`),
    ).size

    await upsertModelo(supabase, {
      slug,
      familia: 'custodio',
      chave_modelo: chave,
      titulo: `${TITULOS_MODELO[chave]} (Custódio)`,
      categoria: CATEGORIA_POR_CHAVE[chave],
      beneficio: '',
      descricao: 'Modelo Custódio — preenchimento automático com campos {{}}.',
      publicado: true,
      vis_publico: false,
      vis_liberado: false,
      vis_pessoas: true,
      planos_liberados: [],
      ordem: i + 1,
      office_id: officeCustodio,
      modo_preenchimento: 'campos',
      arquivo_imprimir_path: imprimir,
      arquivo_imprimir_nome: `${chave}.docx`,
      arquivo_imprimir_bytes: imprimirBytes,
      arquivo_template_path: template,
      arquivo_template_nome: `${chave}.docx`,
      arquivo_template_bytes: templateBytes,
      arquivo_path: template,
      arquivo_nome: `${chave}.docx`,
      arquivo_bytes: templateBytes,
      meta: { familia: 'custodio', chave_modelo: chave },
    })

    if (officeCustodio) {
      const { data: modelo } = await supabase
        .from('conteudo_modelos_prontos')
        .select('id')
        .eq('slug', slug)
        .maybeSingle()
      const mid = modelo ? String((modelo as { id: string }).id) : ''
      if (mid) {
        await supabase
          .from('conteudo_acessos')
          .delete()
          .eq('recurso_tipo', 'modelo')
          .eq('recurso_id', mid)
        await supabase.from('conteudo_acessos').insert({
          recurso_tipo: 'modelo',
          recurso_id: mid,
          office_id: officeCustodio,
          lawyer_id: null,
        })
      }
    }
  }

  for (let i = 0; i < CHAVES_MODELO.length; i++) {
    const chave = CHAVES_MODELO[i] as ChaveModelo
    const slug = `generico-${chave}`
    const imprimir = `originais/${chave}.docx`
    const template = `generico/${chave}.docx`
    const imprimirBytes = fs.statSync(
      path.join(BASE, 'originais', `${chave}.docx`),
    ).size
    const templateBytes = fs.statSync(
      path.join(BASE, 'generico', `${chave}.docx`),
    ).size

    await upsertModelo(supabase, {
      slug,
      familia: 'generico',
      chave_modelo: chave,
      titulo: `${TITULOS_MODELO[chave]} (Genérico)`,
      categoria: CATEGORIA_POR_CHAVE[chave],
      beneficio: '',
      descricao:
        'Modelo genérico Marple — aguardando aprovação do Fernando no ADM.',
      publicado: false,
      vis_publico: true,
      vis_liberado: false,
      vis_pessoas: false,
      planos_liberados: [],
      ordem: 100 + i + 1,
      office_id: null,
      modo_preenchimento: 'campos',
      arquivo_imprimir_path: imprimir,
      arquivo_imprimir_nome: `${chave}.docx`,
      arquivo_imprimir_bytes: imprimirBytes,
      arquivo_template_path: template,
      arquivo_template_nome: `${chave}.docx`,
      arquivo_template_bytes: templateBytes,
      arquivo_path: template,
      arquivo_nome: `${chave}.docx`,
      arquivo_bytes: templateBytes,
      meta: { familia: 'generico', chave_modelo: chave },
    })
  }

  console.log('\nSeed concluído.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
