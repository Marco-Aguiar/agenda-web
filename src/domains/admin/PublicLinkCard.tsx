import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { CheckCircle2, Copy, ExternalLink, Lock } from 'lucide-react'
import { tenantApi } from '../../api/staff'
import type { ReadinessCode } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { Button } from '../../components/ui/Button'
import { ErrorNote } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'

const MISSING: Record<ReadinessCode, string> = {
  SERVICES: 'Cadastrar pelo menos um serviço ou combo',
  PROFESSIONALS: 'Cadastrar pelo menos um profissional',
  PROFESSIONAL_SETUP: 'Deixar um profissional pronto: serviços, preços, horários e agenda definida',
  BUSINESS_HOURS: 'Informar o horário de funcionamento',
  WHATSAPP: 'Conectar o WhatsApp do estabelecimento',
}

export function useReadiness() {
  const { me } = useAuth()
  return useQuery({ queryKey: ['readiness', me.tenantId], queryFn: tenantApi.readiness, refetchOnMount: 'always' })
}

/** Sem liberação, o endereço real não entra no DOM: nem texto, nem href, nem atributo. */
const OPEN_STYLE = 'inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-white/[0.08] px-4 text-sm font-semibold text-on-brand ring-1 ring-white/10 transition-colors duration-150 not-disabled:hover:bg-white/[0.15]'

const MASKED_URL = 'seu-dominio/b/••••••••'

/** Link público do estabelecimento. Só o revela com uma resposta positiva e atual da API. */
export function PublicLinkCard({ title = 'Link de agendamento' }: { title?: string }) {
  const { tenant } = useAuth()
  const toast = useToast()
  const readiness = useReadiness()
  // um "liberado" guardado de antes não vale enquanto a API está sendo consultada
  const checked = readiness.isFetchedAfterMount && !readiness.isFetching && !readiness.isError
  const ready = checked && readiness.data?.ready === true
  const url = ready ? `${window.location.origin}/b/${tenant.slug}` : null

  async function copy() {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Link copiado.')
    } catch {
      toast.error(new Error('Não foi possível copiar. Selecione o link e copie manualmente.'))
    }
  }

  return (
    <section aria-labelledby="public-link-title" className="mb-8 overflow-hidden rounded-2xl bg-brand text-on-brand shadow-lg">
      <div className="h-1 bg-accent" aria-hidden />
      <div className="p-5 sm:p-6">
        <h2 id="public-link-title" className="text-lg font-semibold">{title}</h2>
        <p role="status" className="mt-2 mb-3 flex items-center gap-2 text-sm font-semibold">
          {ready ? <CheckCircle2 className="size-4 shrink-0" aria-hidden /> : <Lock className="size-4 shrink-0" aria-hidden />}
          {ready ? 'Link liberado. Divulgue no Instagram, no WhatsApp e na entrada da loja.'
            : checked ? 'Link ainda não liberado.'
            : readiness.isError ? 'Não foi possível verificar se o link está liberado.'
            : 'Verificando se o link está liberado...'}
        </p>
        {checked && !ready && (
          <div className="mb-4 text-sm">
            <p>Para os clientes agendarem, falta:</p>
            <ul className="mt-1 list-disc pl-5">
              {readiness.data?.missing.map((code) => <li key={code}>{MISSING[code] ?? 'Concluir uma pendência da configuração'}</li>)}
            </ul>
          </div>
        )}
        {readiness.isError && <div className="mb-4"><ErrorNote error={readiness.error} onRetry={() => readiness.refetch()} /></div>}
        <p className="mb-4 break-all rounded-xl bg-white/[0.08] px-4 py-3 font-mono text-sm ring-1 ring-white/10">{url ?? MASKED_URL}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="accent" icon={<Copy className="size-4" aria-hidden />} onClick={copy} disabled={!url} aria-describedby={url ? undefined : 'link-blocked'}>Copiar link</Button>
          {url ? (
            <a href={url} target="_blank" rel="noreferrer" className={OPEN_STYLE}>
              <ExternalLink className="size-4" aria-hidden /> Abrir
            </a>
          ) : (
            <button type="button" disabled aria-describedby="link-blocked" className={clsx(OPEN_STYLE, 'disabled:cursor-not-allowed disabled:opacity-50')}>
              <ExternalLink className="size-4" aria-hidden /> Abrir
            </button>
          )}
        </div>
        {!url && <p id="link-blocked" className="mt-2 text-sm">O endereço aparece, e os botões são habilitados, quando o link for liberado.</p>}
      </div>
    </section>
  )
}
