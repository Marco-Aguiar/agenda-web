import { ApiError, request } from './client'
import { TERMS_REQUIRED, UNAUTHORIZED } from './session'
import type {
  AgendaSource, AnonymizeResponse, Appointment, AppNotification, AuthResponse, CustomerConsents, LegalAcceptance, BusinessHour, CatalogItem, CreateManagerRequest,
  CreateManualAppointmentRequest, CreateOwnProfessionalRequest, CreateProfessionalRequest, Customer,
  CustomerSummary, ExceptionRequest, FinanceReport, InactiveCustomer, InactiveQuery, ReactivationContact, ReactivationStatus, RotationEntry, Manager, PaymentInput, MeResponse, Offer, PendingPaymentPage, Professional, ReminderRule,
  Readiness, RescheduleManualAppointmentRequest, ScheduleException, SignupRequest, Tenant,
  UpdateProfessionalRequest, UpdateTenantRequest, WhatsAppConnection, WhatsAppConnectRequest, WhatsAppManualRequest, WhatsAppTemplate, WorkWindow,
} from './types'

/** Chamada autenticada do painel. 401 avisa que a sessão acabou; 428, que o dono precisa aceitar os termos; 403 relançado para tratamento local. */
async function staff<T>(path: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET', body?: unknown): Promise<T> {
  try {
    return await request<T>(path, { method, body })
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) window.dispatchEvent(new Event(UNAUTHORIZED))
    if (e instanceof ApiError && e.status === 428) window.dispatchEvent(new Event(TERMS_REQUIRED))
    throw e
  }
}

export class ForbiddenError extends Error {
  readonly status = 403
  constructor() { super('Sem permissão para esta ação.') }
}

export const authApi = {
  signup: (body: SignupRequest) => request<AuthResponse>('/api/auth/signup', { method: 'POST', body }),
  login: (email: string, password: string) =>
    request<AuthResponse>('/api/auth/login', { method: 'POST', body: { email, password } }),
  me: () => staff<MeResponse>('/api/auth/me'),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
  forgotPassword: (email: string) =>
    request<void>('/api/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (token: string, newPassword: string) =>
    request<void>('/api/auth/reset-password', { method: 'POST', body: { token, newPassword } }),
  switchTenant: (tenantId: string) =>
    staff<void>('/api/auth/switch-tenant', 'POST', { tenantId }),
  managers: () => staff<Manager[]>('/api/auth/managers'),
  createManager: (body: CreateManagerRequest) => staff<Manager>('/api/auth/managers', 'POST', body),
  setManagerActive: (id: string, active: boolean) =>
    staff<Manager>(`/api/auth/managers/${id}/active`, 'PATCH', { active }),
}

export const legalApi = {
  acceptance: () => staff<LegalAcceptance>('/api/legal/acceptance'),
  accept: (termsVersion: string, privacyVersion: string) =>
    staff<LegalAcceptance>('/api/legal/acceptance', 'POST', { termsVersion, privacyVersion }),
}

export const tenantApi = {
  get: () => staff<Tenant>('/api/tenant'),
  readiness: () => staff<Readiness>('/api/tenant/readiness'),
  update: (body: UpdateTenantRequest) => staff<Tenant>('/api/tenant', 'PUT', body),
  hours: () => staff<BusinessHour[]>('/api/tenant/business-hours'),
  saveHours: (hours: BusinessHour[]) => staff<BusinessHour[]>('/api/tenant/business-hours', 'PUT', hours),
  reminderRules: () => staff<ReminderRule[]>('/api/tenant/reminder-rules'),
  saveReminderRules: (rules: ReminderRule[]) => staff<ReminderRule[]>('/api/tenant/reminder-rules', 'PUT', rules),
}

export const catalogApi = {
  list: () => staff<CatalogItem[]>('/api/catalog'),
  createService: (name: string) => staff<CatalogItem>('/api/catalog/services', 'POST', { name }),
  createCombo: (name: string, serviceIds: string[]) => staff<CatalogItem>('/api/catalog/combos', 'POST', { name, serviceIds }),
  update: (id: string, body: { name?: string; active?: boolean; serviceIds?: string[] }) =>
    staff<CatalogItem>(`/api/catalog/${id}`, 'PUT', body),
}

export const professionalApi = {
  list: () => staff<Professional[]>('/api/professionals'),
  get: (id: string) => staff<Professional>(`/api/professionals/${id}`),
  create: (body: CreateProfessionalRequest) => staff<Professional>('/api/professionals', 'POST', body),
  createOwn: (body: CreateOwnProfessionalRequest = {}) => staff<Professional>('/api/professionals/me', 'POST', body),
  update: (id: string, body: UpdateProfessionalRequest) => staff<Professional>(`/api/professionals/${id}`, 'PUT', body),
  saveCommission: (id: string, commissionPercent: number) =>
    staff<Professional>(`/api/professionals/${id}/commission`, 'PUT', { commissionPercent }),
  windows: (id: string) => staff<WorkWindow[]>(`/api/professionals/${id}/work-windows`),
  saveWindows: (id: string, windows: WorkWindow[]) => staff<WorkWindow[]>(`/api/professionals/${id}/work-windows`, 'PUT', windows),
  exceptions: (id: string, from: string, to: string) =>
    staff<ScheduleException[]>(`/api/professionals/${id}/exceptions?from=${from}&to=${to}`),
  addException: (id: string, body: ExceptionRequest) => staff<ScheduleException>(`/api/professionals/${id}/exceptions`, 'POST', body),
  deleteException: (id: string, exceptionId: string) => staff<void>(`/api/professionals/${id}/exceptions/${exceptionId}`, 'DELETE'),
  offers: (id: string) => staff<Offer[]>(`/api/professionals/${id}/services`),
  saveOffers: (id: string, offers: Offer[]) => staff<Offer[]>(`/api/professionals/${id}/services`, 'PUT', offers),
  agendaSource: (id: string) => staff<AgendaSource>(`/api/professionals/${id}/agenda-source`),
  declareInternal: (id: string) => staff<AgendaSource>(`/api/professionals/${id}/agenda-source/internal`, 'PUT'),
  revokeInternal: (id: string) => staff<AgendaSource>(`/api/professionals/${id}/agenda-source/internal`, 'DELETE'),
}

export const appointmentApi = {
  agenda: (from: string, to: string, professionalId?: string) =>
    staff<Appointment[]>(`/api/appointments?from=${from}&to=${to}${professionalId ? `&professionalId=${professionalId}` : ''}`),
  /** Sem pagamento, o atendimento fica concluído com pagamento pendente. */
  complete: (id: string, payment?: PaymentInput) =>
    staff<Appointment>(`/api/appointments/${id}/complete`, 'POST', payment && { attended: true, ...payment }),
  savePayment: (id: string, payment: PaymentInput) => staff<Appointment>(`/api/appointments/${id}/payment`, 'PUT', payment),
  noShow: (id: string) => staff<Appointment>(`/api/appointments/${id}/no-show`, 'POST'),
  cancel: (id: string) => staff<Appointment>(`/api/appointments/${id}/cancel`, 'POST'),
  createManual: (body: CreateManualAppointmentRequest) =>
    staff<Appointment>('/api/appointments/manual', 'POST', body),
  rescheduleManual: (id: string, body: RescheduleManualAppointmentRequest) =>
    staff<Appointment>(`/api/appointments/${id}/reschedule`, 'POST', body),
}

export const HISTORY_PAGE_SIZE = 20
export const INACTIVE_PAGE_SIZE = 20

export const rotationApi = {
  list: () => staff<RotationEntry[]>('/api/rotation'),
}

export const customerApi = {
  list: (search: string, page = 0) => staff<Customer[]>(`/api/customers?search=${encodeURIComponent(search)}&page=${page}&size=30`),
  block: (id: string) => staff<Customer>(`/api/customers/${id}/block`, 'POST'),
  unblock: (id: string) => staff<Customer>(`/api/customers/${id}/unblock`, 'POST'),
  summary: (id: string) => staff<CustomerSummary>(`/api/customers/${id}/summary`),
  inactive: ({ days, sort, includeNeverVisited, recontactDays, page }: InactiveQuery) =>
    staff<InactiveCustomer[]>(
      `/api/customers/inactive?days=${days}&sort=${sort}&includeNeverVisited=${includeNeverVisited}&page=${page}&size=${INACTIVE_PAGE_SIZE}${recontactDays === undefined ? '' : `&recontactDays=${recontactDays}`}`,
    ),
  reactivation: (id: string) => staff<ReactivationStatus>(`/api/customers/${id}/reactivation`),
  markContacted: (id: string, note?: string) =>
    staff<ReactivationContact>(`/api/customers/${id}/reactivation/contact`, 'POST', note ? { note } : undefined),
  setOptOut: (id: string, optOut: boolean) => staff<ReactivationStatus>(`/api/customers/${id}/reactivation/opt-out`, 'PUT', { optOut }),
  consents: (id: string) => staff<CustomerConsents>(`/api/customers/${id}/consents`),
  /** Cada chamada grava auditoria: não use para pré-visualizar. */
  exportData: (id: string) => staff<unknown>(`/api/customers/${id}/export`),
  anonymize: (id: string, reason?: string) =>
    staff<AnonymizeResponse>(`/api/customers/${id}/anonymize`, 'POST', reason ? { reason } : undefined),
  history: (id: string, page = 0) => staff<Appointment[]>(`/api/customers/${id}/appointments?page=${page}&size=${HISTORY_PAGE_SIZE}`),
}

export const financeApi = {
  pendingPayments: ({ page = 0, size = 20, professionalId }: { page?: number; size?: number; professionalId?: string }) =>
    staff<PendingPaymentPage>(`/api/finance/pending-payments?page=${page}&size=${size}${professionalId ? `&professionalId=${professionalId}` : ''}`),
  report: (from: string, to: string, professionalId?: string) =>
    staff<FinanceReport>(`/api/finance/report?from=${from}&to=${to}${professionalId ? `&professionalId=${professionalId}` : ''}`),
}

export const notificationApi = {
  list: () => staff<AppNotification[]>('/api/notifications'),
  read: (id: string) => staff<void>(`/api/notifications/${id}/read`, 'POST'),
}

export const integrationApi = {
  googleStatus: () => staff<{ connected: boolean }>('/api/integrations/google/status'),

  googleConnect: async (): Promise<string> => {
    const { url } = await staff<{ url: string }>('/api/integrations/google/connect')
    return url
  },

  googleDisconnect: () => staff<void>('/api/integrations/google/disconnect', 'DELETE'),

  whatsapp: () => staff<WhatsAppConnection>('/api/integrations/whatsapp'),
  whatsappConnect: (body: WhatsAppConnectRequest) => staff<WhatsAppConnection>('/api/integrations/whatsapp/connect', 'POST', body),
  whatsappImport: (body: WhatsAppManualRequest) => staff<WhatsAppConnection>('/api/integrations/whatsapp/manual', 'POST', body),
  /** Sem corpo (ou só com pin): repete as etapas na Meta com a credencial já guardada. */
  whatsappReconnect: (body?: WhatsAppConnectRequest) => staff<WhatsAppConnection>('/api/integrations/whatsapp/reconnect', 'POST', body),
  whatsappDisconnect: () => staff<WhatsAppConnection>('/api/integrations/whatsapp', 'DELETE'),
  whatsappTemplates: () => staff<WhatsAppTemplate[]>('/api/integrations/whatsapp/templates'),
  whatsappSyncTemplates: () => staff<WhatsAppTemplate[]>('/api/integrations/whatsapp/templates/sync', 'POST'),
}
