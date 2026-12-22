import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { RequireAuth, RequireOwner } from './auth/AuthProvider'
import { Spinner } from './components/ui/feedback'

const AdminLayout = lazy(() => import('./features/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })))
const AgendaPage = lazy(() => import('./features/admin/AgendaPage').then((m) => ({ default: m.AgendaPage })))
const LoginPage = lazy(() => import('./features/admin/AuthPages').then((m) => ({ default: m.LoginPage })))
const SignupPage = lazy(() => import('./features/admin/AuthPages').then((m) => ({ default: m.SignupPage })))
const ForgotPasswordPage = lazy(() => import('./features/admin/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })))
const ResetPasswordPage = lazy(() => import('./features/admin/AuthPages').then((m) => ({ default: m.ResetPasswordPage })))
const CatalogPage = lazy(() => import('./features/admin/CatalogPage').then((m) => ({ default: m.CatalogPage })))
const CustomersPage = lazy(() => import('./features/admin/CustomersPage').then((m) => ({ default: m.CustomersPage })))
const OnboardingPage = lazy(() => import('./features/admin/OnboardingPage').then((m) => ({ default: m.OnboardingPage })))
const ProfessionalPage = lazy(() => import('./features/admin/ProfessionalPage').then((m) => ({ default: m.ProfessionalPage })))
const SettingsPage = lazy(() => import('./features/admin/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const TeamPage = lazy(() => import('./features/admin/TeamPage').then((m) => ({ default: m.TeamPage })))
const BookingPage = lazy(() => import('./features/public/BookingPage').then((m) => ({ default: m.BookingPage })))
const ManagePage = lazy(() => import('./features/public/ManagePage').then((m) => ({ default: m.ManagePage })))
const PublicShell = lazy(() => import('./features/public/PublicShell').then((m) => ({ default: m.PublicShell })))

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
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
        <Route path="/painel/esqueci-senha" element={<ForgotPasswordPage />} />
        <Route path="/painel/resetar-senha" element={<ResetPasswordPage />} />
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
    </Suspense>
  )
}
