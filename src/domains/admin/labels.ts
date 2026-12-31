import type { AppointmentStatus, PaymentMethod } from '../../api/types'
import type { Tone } from '../../components/ui/Badge'

export const STATUS: Record<AppointmentStatus, { label: string; tone: Tone }> = {
  HOLD: { label: 'Reservado', tone: 'neutral' },
  CONFIRMED: { label: 'Confirmado', tone: 'info' },
  COMPLETED: { label: 'Concluído', tone: 'good' },
  NO_SHOW: { label: 'Faltou', tone: 'bad' },
  CANCELLED: { label: 'Cancelado', tone: 'neutral' },
  RESCHEDULED: { label: 'Remarcado', tone: 'neutral' },
}

export const PAYMENT_METHODS: Record<PaymentMethod, string> = {
  CASH: 'Dinheiro',
  PIX: 'Pix',
  CREDIT_CARD: 'Cartão de crédito',
  DEBIT_CARD: 'Cartão de débito',
  OTHER: 'Outro',
}
