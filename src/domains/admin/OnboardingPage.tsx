import { useQueries, useQuery } from '@tanstack/react-query'
import { Check, Circle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { catalogApi, professionalApi, tenantApi } from '../../api/staff'
import { useAuth } from '../../auth/AuthProvider'
import { PageHeader } from '../../components/ui/feedback'

/** Primeiros passos para o dono: valida se o estabelecimento está pronto para receber agendamentos. */
export function OnboardingPage() {
  const { me, tenant } = useAuth()
  const tenantId = me.tenantId

  const catalog = useQuery({
    queryKey: ['catalog', tenantId],
    queryFn: catalogApi.list,
  })

  const team = useQuery({
    queryKey: ['professionals', tenantId],
    queryFn: professionalApi.list,
  })

  const hours = useQuery({
    queryKey: ['business-hours', tenantId],
    queryFn: tenantApi.hours,
  })

  const activeCatalog = (catalog.data ?? []).filter((item) => item.active)
  const activeProfessionals = (team.data ?? []).filter((pro) => pro.active)

  const offersQueries = useQueries({
    queries: activeProfessionals.map((pro) => ({
      queryKey: ['offers', tenantId, pro.id],
      queryFn: () => professionalApi.offers(pro.id),
    })),
  })

  const windowsQueries = useQueries({
    queries: activeProfessionals.map((pro) => ({
      queryKey: ['windows', tenantId, pro.id],
      queryFn: () => professionalApi.windows(pro.id),
    })),
  })

  const activeCatalogIds = new Set(activeCatalog.map((item) => item.id))

  const professionalReady = activeProfessionals.some((_, index) => {
    const offers = offersQueries[index]?.data
    const windows = windowsQueries[index]?.data

    const hasActiveService = offers?.some(
      (offer) => offer.active && activeCatalogIds.has(offer.serviceId),
    )

    const hasWorkingHours = windows && windows.length > 0

    return Boolean(hasActiveService && hasWorkingHours)
  })

  const professionalSetupLoading =
    team.isPending ||
    offersQueries.some((query) => query.isPending) ||
    windowsQueries.some((query) => query.isPending)

  const professionalSetupError =
    team.isError ||
    offersQueries.some((query) => query.isError) ||
    windowsQueries.some((query) => query.isError)

  const steps = [
    {
      done: activeCatalog.length > 0,
      title: 'Cadastre os serviços',
      text: 'Corte, barba, manicure e os combos que você oferece.',
      to: '/painel/servicos',
      cta: 'Cadastrar serviços',
    },
    {
      done: activeProfessionals.length > 0,
      title: 'Cadastre a equipe',
      text: 'Cada profissional ganha um login para definir os próprios horários, preços e folgas. Se você também atende, crie seu perfil com o mesmo login de dono.',
      to: '/painel/equipe',
      cta: 'Cadastrar equipe',
    },
    {
      done: (hours.data ?? []).length > 0,
      title: 'Informe o horário de funcionamento',
      text: 'Ele aparece para os clientes na página de agendamento.',
      to: '/painel/configuracoes',
      cta: 'Informar horário',
    },
    {
      done: Boolean(tenant.whatsappPhoneId),
      title: 'Conecte o WhatsApp',
      text: 'Necessário para código de verificação, confirmações e lembretes automáticos. Sem ele, o link público não conclui o agendamento.',
      to: '/painel/configuracoes',
      cta: 'Conectar WhatsApp',
    },
    {
      done: professionalReady,
      title: 'Configure os profissionais para agendamento',
      text: 'Pelo menos um profissional ativo precisa ter serviços, preços, duração e horários de atendimento configurados.',
      to: '/painel/equipe',
      cta: 'Configurar profissionais',
    },
  ]

  const loading =
    catalog.isPending ||
    team.isPending ||
    hours.isPending ||
    professionalSetupLoading

  const completed = steps.filter((step) => step.done).length

  return (
    <>
      <PageHeader
        title={`Bem-vindo, ${tenant.name}!`}
        subtitle="Configure seu estabelecimento para começar a receber agendamentos."
      />

      <div className="mb-5 rounded-xl border border-line bg-surface p-4">
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="font-semibold">Progresso da configuração</p>
          <span className="text-sm text-muted">
            {loading ? 'Verificando...' : `${completed} de ${steps.length} concluídos`}
          </span>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-ink/10">
          <div
            className="h-full rounded-full bg-tonic transition-all"
            style={{ width: `${(completed / steps.length) * 100}%` }}
          />
        </div>
      </div>

      {professionalSetupError && (
        <p role="alert" className="mb-4 rounded-lg bg-tonic-soft p-3 text-sm text-tonic">
          Não foi possível verificar toda a configuração dos profissionais.
          Acesse a equipe e confira os serviços e horários manualmente.
        </p>
      )}

      <ol className="flex flex-col gap-3">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="flex gap-4 rounded-2xl border border-line bg-surface p-4"
          >
            <span
              className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full ${
                step.done
                  ? 'bg-tonic text-white'
                  : 'border border-line text-muted'
              }`}
            >
              {step.done ? (
                <Check className="size-4" aria-hidden />
              ) : (
                <Circle className="size-3" aria-hidden />
              )}
            </span>

            <div className="min-w-0">
              <p className="font-bold">
                {index + 1}. {step.title}
              </p>

              <p className="text-[15px] text-muted">
                {step.text}
              </p>

              <Link
                to={step.to}
                className="mt-2 inline-block text-sm font-semibold underline"
              >
                {step.done ? 'Ver ou editar' : step.cta}
              </Link>
            </div>
          </li>
        ))}

        <li className="flex gap-4 rounded-2xl border border-line bg-surface p-4">
          <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-line text-muted">
            <Circle className="size-3" aria-hidden />
          </span>

          <div className="min-w-0">
            <p className="font-bold">
              6. Divulgue o seu link
            </p>

            <p className="break-all text-[15px] text-muted">
              {window.location.origin}/b/{tenant.slug}
            </p>

            <Link
              to="/painel/configuracoes"
              className="mt-2 inline-block text-sm font-semibold underline"
            >
              Ver configurações
            </Link>
          </div>
        </li>
      </ol>

      <p className="mt-6 text-sm text-muted">
        Cada profissional pode acessar o painel com seu próprio e-mail e senha
        para configurar os horários, serviços, preços e folgas. Se você é o dono
        e também atende, seu perfil profissional usa o mesmo login.
      </p>
    </>
  )
}