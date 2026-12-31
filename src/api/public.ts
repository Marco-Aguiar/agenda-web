import { request } from './client'
import type {
  CalendarResponse, ConfirmResponse, ConsentChoice, CustomerIdentity, LegalInfo, HoldRequest, HoldResponse, PublicAppointment, PublicInfo, RescheduleRequest,
} from './types'

const base = (slug: string) => `/api/public/${encodeURIComponent(slug)}`

export const publicApi = {
  info: (slug: string) => request<PublicInfo>(base(slug)),

  calendar: (slug: string, itemId: string, professionalId: string | null, from: string, days: number) =>
    request<CalendarResponse>(
      `${base(slug)}/availability/calendar?itemId=${itemId}${professionalId ? `&professionalId=${professionalId}` : ''}&from=${from}&days=${days}`,
    ),

  hold: (slug: string, body: HoldRequest) => request<HoldResponse>(`${base(slug)}/appointments`, { method: 'POST', body }),

  /** Público, sem sessão: termos, política e os textos das caixas de consentimento. */
  legal: () => request<LegalInfo>('/api/legal'),

  confirm: (slug: string, appointmentId: string, code: string, consents: ConsentChoice) =>
    request<ConfirmResponse>(`${base(slug)}/appointments/${appointmentId}/confirm`, { method: 'POST', body: { code, ...consents } }),

  requestCode: (slug: string, phone: string) =>
    request<{ sent: boolean }>(`${base(slug)}/me/code`, { method: 'POST', body: { phone } }),

  accessToken: (slug: string, phone: string, code: string) =>
    request<void>(`${base(slug)}/me/token`, { method: 'POST', body: { phone, code } }),

  me: (slug: string) => request<CustomerIdentity>(`${base(slug)}/me`),

  logout: (slug: string) => request<void>(`${base(slug)}/me/logout`, { method: 'POST' }),

  myAppointments: (slug: string) => request<PublicAppointment[]>(`${base(slug)}/me/appointments`),

  cancel: (slug: string, id: string) =>
    request<{ countedAsAbsence: boolean }>(`${base(slug)}/me/appointments/${id}/cancel`, { method: 'POST' }),

  reschedule: (slug: string, id: string, body: RescheduleRequest) =>
    request<PublicAppointment>(`${base(slug)}/me/appointments/${id}/reschedule`, { method: 'POST', body }),

  resendCode: (slug: string, appointmentId: string) =>
    request<void>(`${base(slug)}/appointments/${appointmentId}/resend-code`, { method: 'POST' }),
}
