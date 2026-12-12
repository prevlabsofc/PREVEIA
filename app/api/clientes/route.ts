import type { PostgrestError } from "@supabase/supabase-js";

import { cpfDigitos } from "@/lib/clientes-cpf";
import { buscarClientePorCpfNoEscritorio } from "@/lib/clientes-mesclar";
import { normalizeStatusToDb } from "@/lib/clients-schema";
import { permissoesDoCargo, sanitizarCliente } from "@/lib/permissions/clientes";
import { sessaoComAcesso } from "@/lib/permissions/sessao";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A RPC ainda não existe na base (migração de cargos não aplicada). */
function rpcAusente(erro: PostgrestError | null): boolean {
  return erro?.code === "PGRST202" || erro?.code === "42883";
}

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req);
  if (!contexto) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { sessao, acesso } = contexto;

  // `clientes_visiveis` é SECURITY DEFINER e já devolve o recorte permitido:
  // CPF mascarado e rg/nascimento/observações nulos para cargo restrito.
  let linhas: Record<string, unknown>[] = [];
  const { data, error } = await sessao.supabase.rpc("clientes_visiveis");

  if (error && rpcAusente(error) && acesso.legado) {
    const legado = await sessao.supabase
      .from("clients")
      .select(
        "id, lawyer_id, name, cpf, phone, whatsapp, email, profession, zone, cep, address, city, state, status, created_at, office_id"
      )
      .eq("lawyer_id", sessao.user.id)
      .order("created_at", { ascending: false })
      .limit(500);
    if (legado.error) return Response.json({ error: "erro_consulta" }, { status: 500 });
    linhas = (legado.data as unknown as Record<string, unknown>[]) ?? [];
  } else if (error) {
    return Response.json({ error: "erro_consulta" }, { status: 500 });
  } else {
    linhas = (data as unknown as Record<string, unknown>[]) ?? [];
  }

  const clientes = linhas.map((linha) =>
    sanitizarCliente(linha, acesso.acessoTotal && linha.acesso_total !== false)
  );

  return Response.json(
    { clientes, permissoes: permissoesDoCargo(acesso.cargo, acesso.acessoTotal) },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  const contexto = await sessaoComAcesso(req);
  if (!contexto) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { sessao, acesso } = contexto;
  if (!acesso.acessoTotal) {
    return Response.json({ error: "cargo_sem_permissao" }, { status: 403 });
  }

  let corpo: Record<string, unknown>;
  try {
    corpo = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "payload_invalido" }, { status: 400 });
  }

  // CHECK clients_status_check: só 'active' | 'archived'
  const statusFinal = normalizeStatusToDb(corpo.status ?? "active");
  const cpfNorm = cpfDigitos(corpo.cpf);

  if (cpfNorm) {
    try {
      const existente = await buscarClientePorCpfNoEscritorio(sessao.supabase, {
        cpf: cpfNorm,
        officeId: acesso.officeId,
        lawyerId: sessao.user.id,
      });
      if (existente) {
        return Response.json(
          {
            error: "cpf_duplicado",
            mensagem: "Já existe um cliente com este CPF",
            cliente: {
              id: existente.id,
              name: existente.name,
              cpf: existente.cpf,
            },
          },
          { status: 409 }
        );
      }
    } catch {
      // Se a checagem falhar, ainda tenta inserir — a constraint única cobre no banco.
    }
  }

  const payload: Record<string, unknown> = {
    ...corpo,
    lawyer_id: sessao.user.id,
    status: statusFinal,
  };
  if (cpfNorm) payload.cpf = cpfNorm;
  if (acesso.officeId) payload.office_id = acesso.officeId;

  const { data, error } = await sessao.supabase
    .from("clients")
    .insert(payload)
    .select("id")
    .maybeSingle();

  if (error) {
    if (/unique|duplicate|clients_office_cpf/i.test(error.message)) {
      return Response.json(
        {
          error: "cpf_duplicado",
          mensagem: "Já existe um cliente com este CPF",
        },
        { status: 409 }
      );
    }
    return Response.json({ error: "erro_gravacao", detalhe: error.message }, { status: 500 });
  }
  return Response.json({ ok: true, id: data?.id ?? null });
}
