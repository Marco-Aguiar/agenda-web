import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ErrorNote, Spinner } from '../../components/ui/feedback'
import { usePublic } from '../public/PublicShell'
import { LegalDocs, useLegal } from './LegalDocs'

/** Página pública de termos e privacidade, no rodapé do link do estabelecimento. */
export function LegalPage() {
  const { slug, info } = usePublic()
  const legal = useLegal()
  return (
    <div className="flex flex-col gap-4">
      <Link to={`/b/${slug}`} className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Voltar para o agendamento
      </Link>
      <h1 className="text-2xl font-extrabold">Termos e privacidade</h1>
      <p className="text-[15px] text-muted">
        Seus dados são usados por {info.name} para marcar e lembrar o seu horário. Para ver, corrigir ou apagar seus dados, fale com o estabelecimento.
      </p>
      {legal.isPending && <Spinner />}
      {legal.isError && <ErrorNote error={legal.error} onRetry={() => legal.refetch()} />}
      {legal.data && <LegalDocs legal={legal.data} open />}
    </div>
  )
}
