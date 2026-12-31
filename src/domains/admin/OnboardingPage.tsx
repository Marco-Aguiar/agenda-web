import { useQuery } from '@tanstack/react-query'
import { Check, Circle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { professionalApi } from '../../api/staff'
import type { ReadinessCode } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { PageHeader } from '../../components/ui/feedback'
import { PublicLinkCard, useReadiness } from './PublicLinkCard'

const STEPS: { code: ReadinessCode; title: string; text: string; to: string; cta: string }[] = [
  {
    code: 'SERVICES',
    title: 'Cadastre os serviços',
    text: 'Corte, barba, manicure e os combos que você oferece.',
    to: '/painel/servicos',
    cta: 'Cadastrar serviços',
  },
  {
    code: 'PROFESSIONALS',
    title: 'Cadastre a equipe',
    text: 'Cada profissional ganha um login para definir os próprios horários, preços e folgas. Se você também atende, crie seu perfil com o mesmo login de dono.',
    to: '/painel/equipe',
    cta: 'Cadastrar equipe',
  },
  {
    code: 'BUSINESS_HOURS',
    title: 'Informe o horário de funcionamento',
    text: 'Ele aparece para os clientes na página de agendamento.',
    to: '/painel/configuracoes',
    cta: 'Informar horário',
  },
  {
    code: 'WHATSAPP',
    title: 'Conecte o WhatsApp do estabelecimento',
    text: 'Em Ajustes, entre com a conta do Facebook do seu negócio e escolha o número. É por ele que os clientes recebem código de verificação, confirmações e lembretes.',
    to: '/painel/configuracoes',
    cta: 'Conectar WhatsApp',
  },
  {
    code: 'PROFESSIONAL_SETUP',
    title: 'Configure os profissionais para agendamento',
    text: 'Pelo menos um profissional ativo precisa ter serviços, preços, duração, horários de atendimento e a agenda definida.',
    to: '/painel/equipe',
    cta: 'Configurar profissionais',
  },
]

/** Primeiros passos para o dono. Quem diz o que falta é a API (/api/tenant/readiness). */
export function OnboardingPage() {
  const { me, tenant } = useAuth()
  const readiness = useReadiness()
  const professionals = useQuery({ queryKey: ['professionals', me.tenantId], queryFn: professionalApi.list })
  const noSource = professionals.data?.filter((p) => p.active && p.agendaSource === 'NONE') ?? []
  // sem resposta confiável, nenhum passo aparece como feito
  const missing = readiness.data?.missing
  const completed = missing ? STEPS.filter((step) => !missing.includes(step.code)).length : 0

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
            {missing ? `${completed} de ${STEPS.length} concluídos` : readiness.isError ? 'Não verificado' : 'Verificando...'}
          </span>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-ink/10">
          <div
            className="h-full rounded-full bg-tonic transition-all"
            style={{ width: `${(completed / STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      <ol className="flex flex-col gap-3">
        {STEPS.map((step, index) => {
          const done = missing ? !missing.includes(step.code) : false
          return (
          <li
            key={step.title}
            className="flex gap-4 rounded-2xl border border-line bg-surface p-4"
          >
            <span
              className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full ${
                done
                  ? 'bg-tonic text-white'
                  : 'border border-line text-muted'
              }`}
            >
              {done ? (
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

              {step.code === 'PROFESSIONAL_SETUP' && noSource.length > 0 && (
                <div className="mt-2 rounded-lg bg-pole-soft p-3 text-sm text-pole">
                  <p>Sem agenda definida, estes profissionais ficam fora do link público. Abra cada um e escolha uma opção na aba Perfil:</p>
                  <ul className="mt-1 list-disc pl-5">
                    {noSource.map((p) => (
                      <li key={p.id}><Link to={`/painel/equipe/${p.id}`} className="font-semibold underline">{p.displayName}</Link></li>
                    ))}
                  </ul>
                </div>
              )}

              <Link
                to={step.to}
                className="mt-2 inline-block text-sm font-semibold underline"
              >
                {done ? 'Ver ou editar' : step.cta}
              </Link>
            </div>
          </li>
          )
        })}
        <li>
          <PublicLinkCard title={`${STEPS.length + 1}. Desbloqueie e divulgue o seu link`} />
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
