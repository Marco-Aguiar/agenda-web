import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { appointmentApi } from '../../api/staff'
import type { Appointment, PaymentInput, PaymentMethod } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { Button } from '../../components/ui/Button'
import { SelectField, TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { centsToReais, reaisToCents } from '../../lib/format'
import { whenShort } from '../../lib/time'
import { PAYMENT_METHODS } from './labels'

type Choice = { kind: 'pay'; payment: PaymentInput } | { kind: 'later' } | { kind: 'noShow' }

/**
 * Serve aos três momentos, decididos pelo estado do agendamento: concluir (confirmado),
 * confirmar pagamento (concluído pendente) e corrigir (já pago).
 */
type Payable = Pick<Appointment, 'id' | 'status' | 'startAt' | 'customerName' | 'serviceName' | 'priceCents' | 'paymentStatus' | 'paidCents' | 'paymentMethod'>

export function PaymentModal({ appointment: a, onClose }: { appointment: Payable; onClose: () => void }) {
  const { me, tenant } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const concluding = a.status === 'CONFIRMED'
  const correcting = a.paymentStatus === 'PAID'
  const [amount, setAmount] = useState(centsToReais(a.paidCents ?? a.priceCents))
  const [method, setMethod] = useState<PaymentMethod | ''>(a.paymentMethod ?? '')
  const [errors, setErrors] = useState<{ amount?: string; method?: string }>({})

  const save = useMutation({
    mutationFn: (choice: Choice) => {
      if (choice.kind === 'noShow') return appointmentApi.noShow(a.id)
      if (choice.kind === 'later') return appointmentApi.complete(a.id)
      return concluding ? appointmentApi.complete(a.id, choice.payment) : appointmentApi.savePayment(a.id, choice.payment)
    },
    onSuccess: (_data, choice) => {
      toast.success(choice.kind === 'noShow' ? 'Falta registrada.' : choice.kind === 'later' ? 'Atendimento concluído. Pagamento pendente.' : correcting ? 'Pagamento corrigido.' : 'Pagamento confirmado.')
      onClose()
    },
    onError: toast.error,
    onSettled: () => Promise.all(['agenda', 'finance', 'customer'].map((key) => queryClient.invalidateQueries({ queryKey: [key, me.tenantId] }))),
  })

  function pay() {
    const paidCents = reaisToCents(amount)
    const next = {
      amount: paidCents === null ? 'Informe um valor, por exemplo 45,00' : undefined,
      method: method ? undefined : 'Escolha a forma de pagamento',
    }
    setErrors(next)
    if (paidCents !== null && method) save.mutate({ kind: 'pay', payment: { paidCents, paymentMethod: method } })
  }

  const busy = save.isPending
  return (
    <Modal
      open
      title={concluding ? 'Concluir atendimento' : correcting ? 'Corrigir pagamento' : 'Confirmar pagamento'}
      onClose={onClose}
      footer={
        <>
          {concluding ? (
            <>
              <Button variant="ghost" disabled={busy} onClick={() => save.mutate({ kind: 'noShow' })}>Marcar falta</Button>
              <Button variant="secondary" disabled={busy} onClick={() => save.mutate({ kind: 'later' })}>Concluir sem pagamento</Button>
            </>
          ) : (
            <Button variant="secondary" onClick={onClose}>Voltar</Button>
          )}
          <Button type="submit" form="payment" loading={busy}>{correcting ? 'Salvar correção' : 'Confirmar pagamento'}</Button>
        </>
      }
    >
      <form id="payment" className="flex flex-col gap-4" noValidate onSubmit={(e) => { e.preventDefault(); pay() }}>
        <p className="text-[15px] text-muted">
          {a.customerName}, {a.serviceName}, {whenShort(a.startAt, tenant.timezone)}.
          {concluding && ' O cliente veio? Informe quanto pagou ou marque falta.'}
        </p>
        <TextField label="Valor pago (R$)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={errors.amount} />
        <SelectField label="Forma de pagamento" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod | '')} error={errors.method}>
          <option value="">Escolha</option>
          {Object.entries(PAYMENT_METHODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
      </form>
    </Modal>
  )
}
