import { Navigate, Route, Routes } from 'react-router-dom'
import { RequireAuth, RequireOwner } from './auth/AuthProvider'
import { AdminLayout } from './features/admin/AdminLayout'
import { AgendaPage } from './features/admin/AgendaPage'
import { LoginPage, SignupPage } from './features/admin/AuthPages'
import { CatalogPage } from './features/admin/CatalogPage'
import { CustomersPage } from './features/admin/CustomersPage'
import { OnboardingPage } from './features/admin/OnboardingPage'
import { ProfessionalPage } from './features/admin/ProfessionalPage'
import { SettingsPage } from './features/admin/SettingsPage'
import { TeamPage } from './features/admin/TeamPage'
import { BookingPage } from './features/public/BookingPage'
import { ManagePage } from './features/public/ManagePage'
import { PublicShell } from './features/public/PublicShell'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/painel" replace />} />

      {/* Link público de cada estabelecimento */}
      <Route path="/b/:slug" element={<PublicShell />}>
        <Route index element={<BookingPage />} />
        <Route path="meus-agendamentos" element={<ManagePage />} />
      </Route>

      {/* Painel de dono e profissionais */}
      <Route path="/painel/login" element={<LoginPage />} />
      <Route path="/painel/cadastro" element={<SignupPage />} />
      <Route path="/painel" element={<RequireAuth />}>
        <Route element={<AdminLayout />}>
          <Route index element={<AgendaPage />} />
          <Route path="clientes" element={<CustomersPage />} />
          <Route path="minha-agenda" element={<ProfessionalPage own />} />
          <Route element={<RequireOwner />}>
            <Route path="primeiros-passos" element={<OnboardingPage />} />
            <Route path="equipe" element={<TeamPage />} />
            <Route path="equipe/:id" element={<ProfessionalPage />} />
            <Route path="servicos" element={<CatalogPage />} />
            <Route path="configuracoes" element={<SettingsPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/painel" replace />} />
    </Routes>
  )
}
