import { permanentRedirect } from 'next/navigation'

/** Rota antiga — Equipe vive em Institucional. */
export default function EquipeRedirectPage() {
  permanentRedirect('/institucional?tab=equipe')
}
