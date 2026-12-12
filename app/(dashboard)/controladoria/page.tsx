import Link from "next/link";
import { redirect } from "next/navigation";
import { ControladoriaDashboard } from "@/components/controladoria/ControladoriaDashboard";
import { podeAcessarControladoria } from "@/lib/permissions/controladoria";
import { getAuthUser } from "@/lib/auth/get-auth-user";
import { createServerComponentClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ControladoriaPage() {
  const user = await getAuthUser();

  if (!user) redirect("/login");

  const supabase = await createServerComponentClient();

  // lawyers.cargo não existe em produção — usa office_role / role.
  const { data: lawyer } = await supabase
    .from("lawyers")
    .select("role, office_role")
    .eq("id", user.id)
    .maybeSingle();

  const authz = lawyer ? { ...lawyer, cargo: null as string | null } : null;

  if (!podeAcessarControladoria(authz)) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <p className="text-xs font-bold uppercase tracking-widest mb-2" style={{ color: "#D4AF37" }}>
          403
        </p>
        <h1 className="text-2xl font-black text-white mb-2">Acesso restrito</h1>
        <p className="text-sm text-gray-400 mb-6">
          A Controladoria está disponível apenas para sócios e administradores do escritório.
        </p>
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold"
          style={{
            background: "rgba(212,175,55,0.15)",
            color: "#D4AF37",
            border: "1px solid rgba(212,175,55,0.35)",
          }}
        >
          Voltar ao início
        </Link>
      </div>
    );
  }

  return <ControladoriaDashboard />;
}
