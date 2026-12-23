import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { professionalApi } from '../../api/staff'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorNote, PageHeader, Skeleton } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'
import { isEmail, maskPhone } from '../../lib/format'

export function TeamPage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ displayName: '', email: '', phone: '', password: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { me } = useAuth()
  const tenantId = me.tenantId
  const query = useQuery({ queryKey: ['professionals', tenantId], queryFn: professionalApi.list })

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
      <PageHeader title="Equipe" subtitle="Cada profissional tem o próprio login e define os próprios horários."
        actions={<Button icon={<Plus className="size-4" aria-hidden />} onClick={() => setOpen(true)}>Novo profissional</Button>} />

      {query.isPending && <TeamSkeleton />}
      {query.isError && <ErrorNote error={query.error} onRetry={() => query.refetch()} />}
      {query.data && (query.data.length === 0 ? (
        <EmptyState title="Nenhum profissional ainda" action={<Button onClick={() => setOpen(true)}>Cadastrar o primeiro</Button>}>
          Cadastre quem atende os clientes. Se você mesmo atende, cadastre-se aqui também, com outro e-mail.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {query.data.map((p) => (
            <li key={p.id}>
              <Link to={`/painel/equipe/${p.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold">{p.displayName}</p>
                    {!p.active && <Badge tone="neutral">Inativo</Badge>}
                  </div>
                  <p className="text-sm text-muted">{p.email}</p>
                  <p className="text-sm text-muted">Grade de {p.slotStepMin} min</p>
                </div>
                <ChevronRight className="size-5 text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ))}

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
