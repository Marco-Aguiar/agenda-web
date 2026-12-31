import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { authApi, professionalApi } from '../../api/staff'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { Tabs } from '../../components/ui/Tabs'
import { EmptyState, ErrorNote, PageHeader, Skeleton } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { isEmail, maskPhone } from '../../lib/format'
import { Eligibility, sourceReason } from './AgendaSource'
import { RotationPanel } from './RotationPanel'

export function TeamPage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [managerOpen, setManagerOpen] = useState(false)
  const [managerForm, setManagerForm] = useState({ name: '', email: '', phone: '', password: '' })
  const [managerErrors, setManagerErrors] = useState<Record<string, string>>({})
  const [form, setForm] = useState({ displayName: '', email: '', phone: '', password: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { me } = useAuth()
  const [tab, setTab] = useState<'team' | 'rotation'>('team')
  const tenantId = me.tenantId
  const query = useQuery({ queryKey: ['professionals', tenantId], queryFn: professionalApi.list })
  const managers = useQuery({ queryKey: ['managers', tenantId], queryFn: authApi.managers, enabled: me.role === 'OWNER' })

  const create = useMutation({
    mutationFn: () => professionalApi.create({ displayName: form.displayName.trim(), email: form.email.trim(), phone: form.phone || undefined, password: form.password }),
    onSuccess: () => {
      toast.success('Profissional cadastrado. Agora defina os horários e serviços dele.')
      setOpen(false)
      setForm({ displayName: '', email: '', phone: '', password: '' })
      queryClient.invalidateQueries({ queryKey: ['professionals', tenantId] })
    },
    onError: toast.error,
  })

  const createOwn = useMutation({
    mutationFn: () => professionalApi.createOwn({ displayName: me.name }),
    onSuccess: () => {
      toast.success('Perfil profissional criado com o seu login. Agora defina seus horários e serviços.')
      queryClient.invalidateQueries({ queryKey: ['professionals', tenantId] })
      queryClient.invalidateQueries({ queryKey: ['me'] })
    },
    onError: toast.error,
  })

  const createManager = useMutation({
    mutationFn: () => authApi.createManager({ name: managerForm.name.trim(), email: managerForm.email.trim(), phone: managerForm.phone || undefined, password: managerForm.password }),
    onSuccess: () => {
      toast.success('Gerente cadastrado.')
      setManagerOpen(false)
      setManagerForm({ name: '', email: '', phone: '', password: '' })
      queryClient.invalidateQueries({ queryKey: ['managers', tenantId] })
    },
    onError: toast.error,
  })

  const toggleManager = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => authApi.setManagerActive(id, active),
    onSuccess: (_data, variables) => {
      toast.success(variables.active ? 'Gerente reativado.' : 'Gerente desativado. O acesso dele foi revogado.')
      queryClient.invalidateQueries({ queryKey: ['managers', tenantId] })
    },
    onError: toast.error,
  })

  function submitManager(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (managerForm.name.trim().length < 2) next.name = 'Informe o nome'
    if (!isEmail(managerForm.email)) next.email = 'Informe um e-mail válido'
    if (managerForm.password.length < 8) next.password = 'A senha precisa ter pelo menos 8 caracteres'
    setManagerErrors(next)
    if (Object.keys(next).length === 0) createManager.mutate()
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (form.displayName.trim().length < 2) next.displayName = 'Informe o nome'
    if (!isEmail(form.email)) next.email = 'Informe um e-mail válido'
    if (form.password.length < 8) next.password = 'A senha precisa ter pelo menos 8 caracteres'
    setErrors(next)
    if (Object.keys(next).length === 0) create.mutate()
  }

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  return (
    <>
      <PageHeader title="Equipe" subtitle="Profissionais atendem e definem os próprios horários. Gerentes ajudam a administrar o painel."
        actions={<Button icon={<Plus className="size-4" aria-hidden />} onClick={() => setOpen(true)}>Novo profissional</Button>} />

      <Tabs<'team' | 'rotation'> active={tab} onChange={setTab} tabs={[{ id: 'team', label: 'Pessoas' }, { id: 'rotation', label: 'Rodízio' }]} />
      {tab === 'rotation' ? <RotationPanel /> : (
        <>
        {me.role === 'OWNER' && !me.professionalId && (
          <section className="mb-4 rounded-2xl border border-line bg-surface p-4">
            <p className="font-bold">Você também atende?</p>
            <p className="mt-1 text-sm text-muted">Crie seu perfil profissional usando o mesmo login de dono, sem outro e-mail ou senha.</p>
            <Button className="mt-3" loading={createOwn.isPending} onClick={() => createOwn.mutate()}>Eu também atendo</Button>
          </section>
        )}

        {query.isPending && <TeamSkeleton />}
        {query.isError && <ErrorNote error={query.error} onRetry={() => query.refetch()} />}
        {query.data?.some((p) => p.commissionPercent === 0) && (
          <p className="mb-3 rounded-xl bg-brass-soft px-4 py-3 text-sm">
            Há profissional com comissão 0%: os pagamentos confirmados dele vão 100% para a casa.
            {me.role === 'OWNER' ? ' Abra o profissional, na aba Perfil, para ajustar.' : ' Só o dono pode ajustar.'}
          </p>
        )}
        {query.data && (query.data.length === 0 ? (
          <EmptyState title="Nenhum profissional ainda" action={<Button onClick={() => setOpen(true)}>Cadastrar o primeiro</Button>}>
            Cadastre quem atende os clientes. Se você mesmo atende, use o botão “Eu também atendo” com o seu login de dono.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {query.data.map((p) => (
              <li key={p.id}>
                <Link to={`/painel/equipe/${p.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold">{p.displayName}</p>
                      {p.userId === me.userId && <Badge tone="info">Você</Badge>}
                      {!p.active && <Badge tone="neutral">Inativo</Badge>}
                    </div>
                    <p className="text-sm text-muted">{p.email}</p>
                    <p className="text-sm text-muted">Grade de {p.slotStepMin} min · Comissão {p.commissionPercent.toLocaleString('pt-BR')}%</p>
                    <Eligibility eligible={p.active && p.agendaSource !== 'NONE'} reason={sourceReason(p.active, p.agendaSource)} />
                  </div>
                  <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ))}

        {me.role === 'OWNER' && (
          <section className="mt-8">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Gerentes</h2>
                <p className="text-sm text-muted">Ajudam a administrar agenda, equipe e clientes, sem acesso de dono.</p>
              </div>
              <Button variant="secondary" icon={<Plus className="size-4" aria-hidden />} onClick={() => setManagerOpen(true)}>Novo gerente</Button>
            </div>
            {managers.isPending && <TeamSkeleton />}
            {managers.isError && <ErrorNote error={managers.error} onRetry={() => managers.refetch()} />}
            {managers.data && (managers.data.length === 0 ? (
              <EmptyState title="Nenhum gerente ainda">Cadastre uma pessoa de confiança para ajudar na recepção e na agenda.</EmptyState>
            ) : (
              <ul className="flex flex-col gap-3">
                {managers.data.map((manager) => (
                  <li key={manager.userId} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-bold">{manager.name}</p>
                        {!manager.active && <Badge tone="neutral">Inativo</Badge>}
                      </div>
                      <p className="text-sm text-muted">{manager.email}</p>
                    </div>
                    <Button
                      size="sm"
                      variant={manager.active ? 'ghost' : 'secondary'}
                      loading={toggleManager.isPending}
                      onClick={() => toggleManager.mutate({ id: manager.userId, active: !manager.active })}
                    >
                      {manager.active ? 'Desativar' : 'Reativar'}
                    </Button>
                  </li>
                ))}
              </ul>
            ))}
          </section>
        )}
        </>
      )}

      <Modal open={managerOpen} title="Novo gerente" onClose={() => setManagerOpen(false)}
        footer={<><Button variant="secondary" onClick={() => setManagerOpen(false)}>Cancelar</Button><Button type="submit" form="new-manager" loading={createManager.isPending}>Cadastrar</Button></>}>
        <form id="new-manager" onSubmit={submitManager} className="flex flex-col gap-4" noValidate>
          <TextField label="Nome" value={managerForm.name} onChange={(e) => setManagerForm((f) => ({ ...f, name: e.target.value }))} error={managerErrors.name} />
          <TextField label="E-mail de acesso" type="email" value={managerForm.email} onChange={(e) => setManagerForm((f) => ({ ...f, email: e.target.value }))} error={managerErrors.email} inputMode="email" />
          <TextField label="Celular (opcional)" value={managerForm.phone} onChange={(e) => setManagerForm((f) => ({ ...f, phone: maskPhone(e.target.value) }))} inputMode="tel" />
          <TextField label="Senha inicial" type="password" value={managerForm.password} onChange={(e) => setManagerForm((f) => ({ ...f, password: e.target.value }))} error={managerErrors.password} hint="Pelo menos 8 caracteres." autoComplete="new-password" />
        </form>
      </Modal>

      <Modal open={open} title="Novo profissional" onClose={() => setOpen(false)}
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" form="new-pro" loading={create.isPending}>Cadastrar</Button></>}>
        <form id="new-pro" onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <TextField label="Nome" value={form.displayName} onChange={set('displayName')} error={errors.displayName} />
          <TextField label="E-mail de acesso" type="email" value={form.email} onChange={set('email')} error={errors.email} inputMode="email" />
          <TextField label="Celular (opcional)" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: maskPhone(e.target.value) }))} inputMode="tel" hint="Para receber avisos de novos agendamentos por WhatsApp." />
          <TextField label="Senha inicial" type="password" value={form.password} onChange={set('password')} error={errors.password} hint="Pelo menos 8 caracteres. Combine com o profissional como ele vai trocar depois." autoComplete="new-password" />
        </form>
      </Modal>
    </>
  )
}

function TeamSkeleton() {
  return (
    <ul className="flex flex-col gap-3" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex items-center justify-between rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-4 w-24" />
          </div>
          <Skeleton className="size-5 rounded-full" />
        </li>
      ))}
    </ul>
  )
}