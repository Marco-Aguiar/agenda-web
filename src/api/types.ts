// Tipos que espelham os DTOs do backend (agenda-api).

export type StaffRole = 'OWNER' | 'MANAGER' | 'EMPLOYEE' | 'PROFESSIONAL'
export type Role = StaffRole | 'CUSTOMER'

/** Vínculo resumido do usuário com um tenant (usado em MeResponse.tenants quando backend suportar multi-tenant). */
export interface TenantRef { id: string; slug: string; name: string; logoUrl: string | null; role: StaffRole }

export interface AuthResponse { userId: string; tenantId: string; role: Role; name: string | null }
export interface MeResponse {
  userId: string
  tenantId: string
  /** Tenant ativo — igual a tenantId no MVP mono-tenant. Campo futuro para multi-tenant. */
  activeTenantId?: string
  role: StaffRole
  name: string
  email: string
  professionalId: string | null
  /** Todos os vínculos autorizados do usuário. Disponível quando backend suportar multi-tenant. */
  tenants?: TenantRef[]
}
export interface SignupRequest {
  businessName: string; slug?: string; ownerName: string; email: string; phone?: string; password: string
  /** Versões exibidas na tela. Sem elas o dono é criado sem aceite e cai no bloqueio 428. */
  acceptedTermsVersion?: string; acceptedPrivacyVersion?: string
}

export interface Tenant {
  id: string; slug: string; name: string; timezone: string; logoUrl: string | null
  primaryColor: string | null; secondaryColor: string | null; address: string | null; phone: string | null
  minCancelNoticeMin: number; autoCompleteHours: number; trialEndsAt: string | null
}
export type UpdateTenantRequest = Partial<{
  name: string; logoUrl: string; primaryColor: string; secondaryColor: string; address: string; phone: string
  minCancelNoticeMin: number; autoCompleteHours: number
}>
/** weekday: 0 = domingo ... 6 = sábado. Horários em minutos desde 00:00. */
export interface BusinessHour { weekday: number; openMin: number; closeMin: number }

export type ReadinessCode = 'SERVICES' | 'PROFESSIONALS' | 'PROFESSIONAL_SETUP' | 'BUSINESS_HOURS' | 'WHATSAPP'
export interface Readiness { ready: boolean; missing: ReadinessCode[] }

export type ItemKind = 'SERVICE' | 'COMBO'
export interface ComboPart { serviceId: string; name: string }
export interface CatalogItem { id: string; name: string; kind: ItemKind; active: boolean; parts: ComboPart[] }

export interface Professional {
  id: string; userId: string; displayName: string; email: string | null; bufferMin: number; slotStepMin: number; active: boolean
  commissionPercent: number
  /** NONE: sem fonte da agenda, fora do link público, do rodízio e do bot. */
  agendaSource: AgendaSourceKind
}
export type AgendaSourceKind = 'GOOGLE' | 'INTERNAL' | 'NONE'
export interface AgendaSource {
  professionalId: string; source: AgendaSourceKind; eligible: boolean; googleConnected: boolean
  internalDeclaredAt: string | null; internalDeclaredBy: string | null
}
export interface CreateProfessionalRequest { displayName: string; email: string; phone?: string; password: string }
/** Dono que também atende: cria o próprio perfil profissional com o mesmo login. */
export interface CreateOwnProfessionalRequest { displayName?: string }
export interface Manager { userId: string; tenantId: string; role: 'MANAGER'; name: string; email: string; active: boolean }
export interface CreateManagerRequest { name: string; email: string; phone?: string; password: string }
export interface UpdateProfessionalRequest { displayName?: string; bufferMin?: number; slotStepMin?: number; active?: boolean }
export interface WorkWindow { weekday: number; startMin: number; endMin: number }
export type ExceptionKind = 'OFF' | 'WORK'
export interface ScheduleException { id: string; day: string; kind: ExceptionKind; startMin: number | null; endMin: number | null }
export interface ExceptionRequest { day: string; kind: ExceptionKind; startMin: number | null; endMin: number | null }
export interface Offer { serviceId: string; durationMin: number; priceCents: number; active: boolean }

export type AppointmentStatus = 'HOLD' | 'CONFIRMED' | 'COMPLETED' | 'NO_SHOW' | 'CANCELLED' | 'RESCHEDULED'
export interface Appointment {
  id: string; status: AppointmentStatus; startAt: string; endAt: string
  /** customerPhone vem null quando o cliente foi excluído. */
  professionalId: string; professionalName: string; customerId: string; customerName: string; customerPhone: string | null
  serviceId: string; serviceName: string; priceCents: number; countsAsAbsence: boolean; source: 'LINK' | 'WHATSAPP' | 'PANEL'
  /** null fora de COMPLETED; paidCents e paymentMethod só vêm quando PAID. */
  paymentStatus: PaymentStatus | null; paidCents: number | null; paymentMethod: PaymentMethod | null
  /** O cliente não escolheu profissional: o rodízio definiu quem atende. */
  viaRotation: boolean
}

export type PaymentStatus = 'PENDING' | 'PAID'
export type PaymentMethod = 'CASH' | 'PIX' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'OTHER'
/** Dinheiro é sempre inteiro em centavos. */
export interface PaymentInput { paidCents: number; paymentMethod: PaymentMethod }

export interface FinanceTotals { receivedCents: number; paidCount: number }
export interface ProfessionalTotals extends FinanceTotals {
  professionalId: string; professionalName: string; professionalCents: number; houseCents: number; averageTicketCents: number
}
export interface MethodTotals extends FinanceTotals { paymentMethod: PaymentMethod }
export interface FinanceReport {
  from: string; to: string; professionalId: string | null
  totalReceivedCents: number; totalProfessionalCents: number; totalHouseCents: number
  paidCount: number; averageTicketCents: number
  byProfessional: ProfessionalTotals[]; byMethod: MethodTotals[]
}

export interface PendingPayment {
  appointmentId: string; startAt: string; customerId: string; customerName: string; customerPhone: string | null
  serviceId: string; serviceName: string; professionalId: string; professionalName: string
  priceCents: number; daysPending: number
}
/** Os totais valem para o filtro inteiro, não só para a página. */
export interface PendingPaymentPage { items: PendingPayment[]; page: number; size: number; totalCount: number; totalPriceCents: number }

export interface TopService { serviceId: string; serviceName: string; count: number }
export interface CustomerSummary {
  customerId: string; completedVisits: number; paidVisits: number; pendingConfirmationVisits: number
  noShows: number; lastVisitAt: string | null; totalSpentCents: number; averageTicketCents: number
  topServices: TopService[]
}

/** Agendamento manual do painel (telefone/balcão). startAt é ISO instant, ex.: 2027-01-12T13:00:00Z. */
export interface CreateManualAppointmentRequest {
  customerId?: string; customerName?: string; customerPhone?: string; customerEmail?: string
  serviceId: string; professionalId?: string | null; startAt: string; notifyCustomer?: boolean
}
export interface RescheduleManualAppointmentRequest {
  startAt: string; professionalId?: string | null; anyProfessional?: boolean; notifyCustomer?: boolean
}

export type AbsenceLevel = 'NOVO_CLIENTE' | 'NUNCA_FALTA' | 'FALTA_RARAMENTE' | 'FALTA_AS_VEZES' | 'FALTA_COM_FREQUENCIA'
export interface Customer {
  id: string; name: string; email: string | null; phone: string; phoneVerified: boolean
  absenceCount: number; absenceLevel: AbsenceLevel; blocked: boolean
}

export interface AppNotification { id: string; type: string; message: string; appointmentId: string | null; createdAt: string; readAt: string | null }

// ---- API pública (link do cliente)
export interface PublicOffer { itemId: string; durationMin: number; priceCents: number }
export interface PublicProfessional { id: string; displayName: string; offers: PublicOffer[] }
export interface PublicItem { id: string; name: string; kind: ItemKind; parts: string[]; minPriceCents: number }
export interface PublicInfo {
  name: string; slug: string; logoUrl: string | null; primaryColor: string | null; secondaryColor: string | null
  address: string | null; phone: string | null; timezone: string; hours: BusinessHour[]
  items: PublicItem[]; professionals: PublicProfessional[]
  minCancelNoticeMin: number
  /** false: o estabelecimento ainda não pode receber agendamentos pelo link. */
  bookingEnabled: boolean
}

export type ReminderChannel = 'WHATSAPP' | 'EMAIL'
export interface ReminderRule { minutesBefore: number; channel: ReminderChannel }
export type SlotStatus = 'FREE' | 'BOOKED' | 'PENDING' | 'UNAVAILABLE'
export interface CalendarSlot { time: string; startAt: string; status: SlotStatus }
export interface CalendarResponse { timezone: string; from: string; days: { date: string; slots: CalendarSlot[] }[] }
/** Horário escolhido pelo cliente; localStart é o formato que a API espera em `at`. */
export interface PickedSlot { startAt: string; localStart: string }
/** Sem professionalId o rodízio decide quem atende. */
export interface HoldRequest extends Partial<ConsentChoice> { itemId: string; professionalId?: string | null; at: string; name?: string; email?: string; phone?: string }
export interface HoldResponse { appointmentId: string; professionalId: string; startAt: string; holdExpiresAt: string | null; confirmed: boolean }
export interface PublicAppointment {
  id: string; status: AppointmentStatus; startAt: string; endAt: string
  professionalId: string; professionalName: string; serviceId: string; serviceName: string; priceCents: number
}
export interface ConfirmResponse { appointment: PublicAppointment }
export interface CustomerIdentity { customerId: string; name: string }
export interface RescheduleRequest { at: string; professionalId?: string | null; anyProfessional?: boolean }

// ---- Rodízio e reativação (painel)
export interface RotationEntry {
  position: number; professionalId: string; professionalName: string; active: boolean
  turns: number; entryCredit: number; pendingHolds: number; lastTurnAt: string | null; next: boolean
  /** false: inativo ou sem fonte da agenda; vai para o fim da fila e nunca é o próximo. */
  eligible: boolean
}

export type InactiveSort = 'days' | 'spent'
export interface InactiveQuery { days: number; sort: InactiveSort; includeNeverVisited: boolean; recontactDays?: number; page: number }
export interface InactiveCustomer {
  customerId: string; name: string; phone: string; neverVisited: boolean
  lastVisitAt: string | null; daysSinceLastVisit: number | null; customerSince: string
  completedVisits: number; totalSpentCents: number; topService: { serviceId: string; serviceName: string } | null
  lastContactedAt: string | null; lastContactedByName: string | null
  /** Sem consentimento de marketing vigente o cliente aparece, mas não pode ser marcado como contatado. */
  marketingConsent?: boolean; eligible?: boolean
}
export interface ReactivationContact { id: string; contactedAt: string; contactedBy: string; contactedByName: string; note: string | null }
export interface ReactivationStatus {
  customerId: string; optOut: boolean; optOutAt: string | null; optOutByName: string | null
  lastContactAt: string | null
  contacts: ReactivationContact[]
}

// ---- LGPD: termos, consentimento, exportação e exclusão
/** Vem `text` (Markdown) ou `url`, nunca os dois. */
export interface LegalDocument { version: string; effectiveDate: string; url: string | null; text: string | null }
export interface ConsentText { version: string; text: string }
export interface LegalInfo { terms: LegalDocument; privacy: LegalDocument; transactionalConsent: ConsentText; marketingConsent: ConsentText }
export interface LegalAcceptance { required: boolean; enforced: boolean; termsVersion: string; privacyVersion: string; acceptedAt: string | null }
/** As duas caixas do link público. Só são gravadas quando o agendamento é confirmado. */
export interface ConsentChoice { transactionalConsent: boolean; marketingConsent: boolean }
export interface ConsentRecord {
  id: string; type: 'TRANSACTIONAL' | 'MARKETING'; textVersion: string; source: 'LINK' | 'PANEL' | 'WHATSAPP'
  grantedAt: string; revokedAt: string | null; revokedSource: string | null
}
export interface CustomerConsents { customerId: string; transactional: boolean; marketing: boolean; history: ConsentRecord[] }
export interface AnonymizeResponse { customerId: string; anonymizedAt: string; cancelledAppointments: number }

// ---- WhatsApp do estabelecimento (Meta Embedded Signup). Token e PIN nunca vêm da API.
export interface WhatsAppSignup { appId: string | null; configId: string | null; graphApiVersion: string | null }
export interface WhatsAppConnection {
  status: 'NOT_CONNECTED' | 'CONNECTED' | 'ERROR' | 'DISCONNECTED'
  mode: 'REAL' | 'SIMULATED' | 'UNAVAILABLE'
  /** É exatamente o que libera o requisito WHATSAPP da prontidão. */
  active: boolean; simulated: boolean
  wabaId: string | null; phoneNumberId: string | null; displayPhoneNumber: string | null; businessId: string | null
  connectedAt: string | null; lastError: string | null; signup: WhatsAppSignup | null
  source: 'MANUAL' | 'EMBEDDED_SIGNUP' | null
  /** A Meta recusou a assinatura do webhook: envia, mas não recebe. */
  webhookError: string | null
}
export interface WhatsAppManualRequest { wabaId: string; phoneNumberId: string; accessToken: string; displayPhoneNumber?: string; businessId?: string; pin?: string }
export interface WhatsAppConnectRequest { code?: string; wabaId?: string; phoneNumberId?: string; businessId?: string; pin?: string }
export interface WhatsAppTemplate { key: string; name: string; language: string; category: string; status: string; lastError: string | null; checkedAt: string | null }
