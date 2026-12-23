import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { catalogApi } from '../../api/staff'
import type { CatalogItem } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorNote, PageHeader, Spinner } from '../../components/ui/feedback'
import { useToast } from '../../components/ui/Toast'

type Dialog = { mode: 'service' } | { mode: 'combo' } | { mode: 'edit'; item: CatalogItem } | null

export function CatalogPage() {
  const { me } = useAuth()
  const tenantId = me.tenantId
  const toast = useToast()
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<Dialog>(null)
  const query = useQuery({ queryKey: ['catalog', tenantId], queryFn: catalogApi.list })
  const done = (message: string) => { toast.success(message); setDialog(null); queryClient.invalidateQueries({ queryKey: ['catalog', tenantId] }) }

  return (
    <>
      <PageHeader title="Serviços" subtitle="O que você oferece. O preço e a duração são definidos por cada profissional."
        actions={<><Button variant="secondary" icon={<Plus className="size-4" aria-hidden />} onClick={() => setDialog({ mode: 'combo' })}>Novo combo</Button><Button icon={<Plus className="size-4" aria-hidden />} onClick={() => setDialog({ mode: 'service' })}>Novo serviço</Button></>} />

      {query.isPending && <Spinner />}
      {query.isError && <ErrorNote error={query.error} onRetry={() => query.refetch()} />}
      {query.data && (query.data.length === 0 ? (
        <EmptyState title="Nenhum serviço ainda" action={<Button onClick={() => setDialog({ mode: 'service' })}>Cadastrar o primeiro</Button>}>
          Comece com os serviços simples, como Corte e Barba. Depois monte combos, como Corte + Barba.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {query.data.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold">{item.name}</p>
                  {item.kind === 'COMBO' && <Badge tone="info">Combo</Badge>}
                  {!item.active && <Badge tone="neutral">Inativo</Badge>}
                </div>
                {item.kind === 'COMBO' && <p className="text-sm text-muted">{item.parts.map((p) => p.name).join(' + ')}</p>}
              </div>
              <Button size="sm" variant="secondary" onClick={() => setDialog({ mode: 'edit', item })}>Editar</Button>
            </li>
          ))}
        </ul>
      ))}

      <CreateDialog kind="service" open={dialog?.mode === 'service'} services={[]} onClose={() => setDialog(null)} onDone={() => done('Serviço criado.')} />
      <CreateDialog kind="combo" open={dialog?.mode === 'combo'} services={(query.data ?? []).filter((i) => i.kind === 'SERVICE' && i.active)} onClose={() => setDialog(null)} onDone={() => done('Combo criado.')} />
      <EditDialog item={dialog?.mode === 'edit' ? dialog.item : null} services={(query.data ?? []).filter((i) => i.kind === 'SERVICE' && i.active)} onClose={() => setDialog(null)} onDone={() => done('Alterações salvas.')} />
    </>
  )
}

function ServicePicker({ services, selected, onChange }: { services: CatalogItem[]; selected: string[]; onChange: (ids: string[]) => void }) {
  if (services.length < 2) return <p className="rounded-lg bg-brass-soft p-3 text-sm text-[#7a5d12]">Cadastre pelo menos 2 serviços simples antes de montar um combo.</p>
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold">Quais serviços fazem parte?</legend>
      {services.map((s) => (
        <label key={s.id} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5">
          <input type="checkbox" className="size-5" checked={selected.includes(s.id)}
            onChange={(e) => onChange(e.target.checked ? [...selected, s.id] : selected.filter((x) => x !== s.id))} />
          {s.name}
        </label>
      ))}
    </fieldset>
  )
}

function CreateDialog({ kind, open, services, onClose, onDone }: { kind: 'service' | 'combo'; open: boolean; services: CatalogItem[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [parts, setParts] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { if (open) { setName(''); setParts([]); setError(null) } }, [open])

  const create = useMutation({
    mutationFn: () => (kind === 'service' ? catalogApi.createService(name.trim()) : catalogApi.createCombo(name.trim(), parts)),
    onSuccess: onDone,
    onError: toast.error,
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    if (name.trim().length < 2) return setError('Informe o nome')
    if (kind === 'combo' && parts.length < 2) return setError('Escolha pelo menos 2 serviços')
    setError(null)
    create.mutate()
  }

  return (
    <Modal open={open} title={kind === 'service' ? 'Novo serviço' : 'Novo combo'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit" form={`create-${kind}`} loading={create.isPending}>Criar</Button></>}>
      <form id={`create-${kind}`} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField label="Nome" value={name} onChange={(e) => setName(e.target.value)} error={error && !name.trim() ? error : null} placeholder={kind === 'service' ? 'Corte' : 'Corte + Barba'} />
        {kind === 'combo' && <ServicePicker services={services} selected={parts} onChange={setParts} />}
        {error && name.trim() && <p role="alert" className="text-sm text-pole">{error}</p>}
      </form>
    </Modal>
  )
}

function EditDialog({ item, services, onClose, onDone }: { item: CatalogItem | null; services: CatalogItem[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [active, setActive] = useState(true)
  const [parts, setParts] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (item) { setName(item.name); setActive(item.active); setParts(item.parts.map((p) => p.serviceId)); setError(null) }
  }, [item])

  const save = useMutation({
    mutationFn: () => catalogApi.update(item!.id, { name: name.trim(), active, ...(item!.kind === 'COMBO' ? { serviceIds: parts } : {}) }),
    onSuccess: onDone,
    onError: toast.error,
  })

  return (
    <Modal open={!!item} title="Editar" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit" form="edit-item" loading={save.isPending}>Salvar</Button></>}>
      <form id="edit-item" onSubmit={(e: FormEvent) => {
        e.preventDefault()
        if (name.trim().length < 2) return setError('Informe o nome')
        if (item?.kind === 'COMBO' && parts.length < 2) return setError('Escolha pelo menos 2 serviços')
        setError(null); save.mutate()
      }} className="flex flex-col gap-4" noValidate>
        <TextField label="Nome" value={name} onChange={(e) => setName(e.target.value)} />
        {item?.kind === 'COMBO' && <ServicePicker services={services} selected={parts} onChange={setParts} />}
        <label className="flex items-center gap-3 text-[15px]">
          <input type="checkbox" className="size-5" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Disponível para agendamento
        </label>
        {error && <p role="alert" className="text-sm text-pole">{error}</p>}
      </form>
    </Modal>
  )
}
