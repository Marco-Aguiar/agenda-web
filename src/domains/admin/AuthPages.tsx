import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { authApi } from '../../api/staff'
import { Button } from '../../components/ui/Button'
import { CheckField, TextField } from '../../components/ui/Field'
import { ErrorNote, Spinner } from '../../components/ui/feedback'
import { ApiError } from '../../api/client'
import { LegalDocs, useLegal } from '../legal/LegalDocs'
import { isEmail, maskPhone } from '../../lib/format'
import { useSession } from '../../auth/AuthProvider'

function AuthFrame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-tile">
      <div className="checker h-24" aria-hidden />
      <main className="mx-auto -mt-8 max-w-md px-5 pb-12">
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <h1 className="text-2xl font-extrabold">{title}</h1>
          <p className="mb-5 mt-1 text-[15px] text-muted">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  )
}

export function LoginPage() {
  const { data: me } = useSession()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { state } = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)

  if (me) return <Navigate to="/painel" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setLoading(true); setFailure(null)
    try {
      await authApi.login(email.trim(), password)
      queryClient.clear()
      navigate('/painel', { replace: true })
    } catch (error) {
      setFailure(error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthFrame title="Entrar no painel" subtitle="Use o e-mail e a senha do seu cadastro.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        {state?.message && <p className="rounded-lg bg-tonic-soft px-3 py-2 text-sm text-tonic">{state.message}</p>}
        <TextField label="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" inputMode="email" required />
        <TextField label="Senha" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        {failure !== null && <ErrorNote error={failure} />}
        <Button type="submit" size="lg" loading={loading}>Entrar</Button>
        <p className="text-center text-sm text-muted">Ainda não tem conta? <Link to="/painel/cadastro" className="font-semibold text-ink underline">Cadastre seu estabelecimento</Link></p>
        <p className="text-center text-sm text-muted"><Link to="/painel/esqueci-senha" className="font-semibold text-ink underline">Esqueci minha senha</Link></p>
      </form>
    </AuthFrame>
  )
}

export function ForgotPasswordPage() {
  const { data: me } = useSession()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)

  if (me) return <Navigate to="/painel" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!isEmail(email)) return setFailure(new Error('Informe um e-mail válido'))
    setLoading(true); setFailure(null)
    try {
      await authApi.forgotPassword(email.trim())
      setSent(true)
    } catch (error) {
      setFailure(error)
    } finally {
      setLoading(false)
    }
  }

  if (sent) {
    return (
      <AuthFrame title="Verifique seu e-mail" subtitle="Se o e-mail estiver cadastrado, você receberá as instruções em breve.">
        <Link to="/painel/login" className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-line bg-surface font-semibold hover:bg-line/40">
          Voltar para o login
        </Link>
      </AuthFrame>
    )
  }

  return (
    <AuthFrame title="Redefinir senha" subtitle="Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField label="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
        {failure !== null && <ErrorNote error={failure} />}
        <Button type="submit" size="lg" loading={loading}>Enviar link</Button>
        <p className="text-center text-sm text-muted"><Link to="/painel/login" className="font-semibold text-ink underline">Voltar para o login</Link></p>
      </form>
    </AuthFrame>
  )
}

export function ResetPasswordPage() {
  const { data: me } = useSession()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const resetToken = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)

  if (me) return <Navigate to="/painel" replace />

  if (!resetToken) {
    return (
      <AuthFrame title="Link inválido" subtitle="Este link de redefinição de senha é inválido ou expirou.">
        <Link to="/painel/esqueci-senha" className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-line bg-surface font-semibold hover:bg-line/40">
          Solicitar novo link
        </Link>
      </AuthFrame>
    )
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (password.length < 8) return setFailure(new Error('A senha precisa ter pelo menos 8 caracteres'))
    if (password !== confirm) return setFailure(new Error('As senhas não coincidem'))
    setLoading(true); setFailure(null)
    try {
      await authApi.resetPassword(resetToken, password)
      navigate('/painel/login', { replace: true, state: { message: 'Senha redefinida. Entre com a nova senha.' } })
    } catch (error) {
      setFailure(error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthFrame title="Nova senha" subtitle="Escolha uma senha com pelo menos 8 caracteres.">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField label="Nova senha" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" hint="Pelo menos 8 caracteres." />
        <TextField label="Confirmar senha" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
        {failure !== null && <ErrorNote error={failure} />}
        <Button type="submit" size="lg" loading={loading}>Redefinir senha</Button>
      </form>
    </AuthFrame>
  )
}

export function SignupPage() {
  const { data: me } = useSession()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const legal = useLegal()
  const [form, setForm] = useState({ businessName: '', ownerName: '', email: '', phone: '', password: '', slug: '' })
  const [accepted, setAccepted] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)

  if (me) return <Navigate to="/painel" replace />

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (form.businessName.trim().length < 2) next.businessName = 'Informe o nome do estabelecimento'
    if (form.ownerName.trim().length < 2) next.ownerName = 'Informe o seu nome'
    if (!isEmail(form.email)) next.email = 'Informe um e-mail válido'
    if (form.password.length < 8) next.password = 'A senha precisa ter pelo menos 8 caracteres'
    if (!accepted) next.accepted = 'Para criar a conta, marque que leu e aceita os dois documentos'
    setErrors(next)
    if (Object.keys(next).length > 0 || !legal.data) return

    const shown = legal.data
    setLoading(true); setFailure(null)
    try {
      await authApi.signup({
        businessName: form.businessName.trim(), ownerName: form.ownerName.trim(), email: form.email.trim(),
        password: form.password, phone: form.phone || undefined, slug: form.slug.trim() || undefined,
        acceptedTermsVersion: shown.terms.version, acceptedPrivacyVersion: shown.privacy.version,
      })
      queryClient.clear()
      navigate('/painel/primeiros-passos', { replace: true })
    } catch (error) {
      setFailure(error)
      // 409 pode ser termos atualizados com a tela aberta: mostra a versão nova e pede o aceite de novo
      if (error instanceof ApiError && error.status === 409) {
        const fresh = (await legal.refetch()).data
        if (fresh && (fresh.terms.version !== shown.terms.version || fresh.privacy.version !== shown.privacy.version)) setAccepted(false)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthFrame title="Cadastre seu estabelecimento" subtitle="Leva um minuto. Depois você configura equipe, serviços e horários.">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField label="Nome do estabelecimento" value={form.businessName} onChange={set('businessName')} error={errors.businessName} />
        <TextField label="Seu nome" value={form.ownerName} onChange={set('ownerName')} error={errors.ownerName} autoComplete="name" />
        <TextField label="E-mail" type="email" value={form.email} onChange={set('email')} error={errors.email} autoComplete="email" inputMode="email" />
        <TextField label="Celular (opcional)" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: maskPhone(e.target.value) }))} inputMode="tel" autoComplete="tel" placeholder="(15) 99999-0000" />
        <TextField label="Senha" type="password" value={form.password} onChange={set('password')} error={errors.password} hint="Pelo menos 8 caracteres." autoComplete="new-password" />
        <TextField label="Endereço do link (opcional)" value={form.slug} onChange={set('slug')} hint="Se ficar vazio, usamos o nome do estabelecimento. Exemplo: barbearia-do-ze" />
        {legal.isPending && <Spinner />}
        {legal.isError && <ErrorNote error={legal.error} onRetry={() => legal.refetch()} />}
        {legal.data && (
          <>
            <LegalDocs legal={legal.data} />
            <CheckField label="Li e aceito os termos de uso e a política de privacidade" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} error={errors.accepted} />
          </>
        )}
        {failure !== null && <ErrorNote error={failure} />}
        <Button type="submit" size="lg" loading={loading}>Criar minha agenda</Button>
        <p className="text-center text-sm text-muted">Já tem conta? <Link to="/painel/login" className="font-semibold text-ink underline">Entrar</Link></p>
      </form>
    </AuthFrame>
  )
}
