import { redirect } from 'next/navigation'

/** Rota legada — redireciona para /contratos (Contrato + Procuração). */
export default function HonorariosRedirectPage() {
  redirect('/contratos')
}
