import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OnboardingPage } from '../domains/admin/OnboardingPage'
import { SettingsPage } from '../domains/admin/SettingsPage'
import { renderStaff } from './helpers'

afterEach(() => vi.unstubAllGlobals())

const readiness = (body: object) => ({ 'GET /api/tenant/readiness': () => ({ body }) })
const copyButton = () => screen.getByRole('button', { name: 'Copiar link' })

describe('trava de publicação no painel', () => {
  it('link travado: lista o que falta e não deixa copiar', async () => {
    renderStaff('OWNER', <OnboardingPage />, readiness({ ready: false, missing: ['SERVICES', 'WHATSAPP'] }))
    expect(await screen.findByText('Link ainda não liberado.')).toBeInTheDocument()
    expect(screen.getByText('Cadastrar pelo menos um serviço ou combo')).toBeInTheDocument()
    expect(screen.getByText('Conectar o WhatsApp')).toBeInTheDocument()
    expect(screen.getByText('3 de 5 concluídos')).toBeInTheDocument()
    expect(copyButton()).toBeDisabled()
    expect(screen.getByText(/A cópia é habilitada/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cadastrar serviços' })).toHaveAttribute('href', '/painel/servicos')
    expect(screen.queryByText(/Google/)).not.toBeInTheDocument()
  })

  it('link liberado: copia o endereço público', async () => {
    const user = userEvent.setup()
    const write = vi.spyOn(navigator.clipboard, 'writeText')
    renderStaff('OWNER', <OnboardingPage />, readiness({ ready: true, missing: [] }))
    await screen.findByText(/Link liberado/)
    await user.click(copyButton())
    await waitFor(() => expect(write).toHaveBeenCalledWith(`${window.location.origin}/b/b`))
  })

  it('erro na verificação não libera o link nem marca passos', async () => {
    renderStaff('OWNER', <OnboardingPage />, { 'GET /api/tenant/readiness': () => ({ status: 500, body: { error: 'Erro interno' } }) })
    expect(await screen.findByText('Não foi possível verificar se o link está liberado.')).toBeInTheDocument()
    expect(screen.getByText('Não verificado')).toBeInTheDocument()
    expect(copyButton()).toBeDisabled()
  })

  it('a tela de ajustes respeita a mesma trava', async () => {
    renderStaff('OWNER', <SettingsPage />, readiness({ ready: false, missing: ['BUSINESS_HOURS'] }))
    expect(await screen.findByText('Informar o horário de funcionamento')).toBeInTheDocument()
    expect(copyButton()).toBeDisabled()
  })
})
