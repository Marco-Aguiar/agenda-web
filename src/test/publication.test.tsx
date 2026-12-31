import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OnboardingPage } from '../domains/admin/OnboardingPage'
import { SettingsPage } from '../domains/admin/SettingsPage'
import { renderStaff } from './helpers'

afterEach(() => vi.unstubAllGlobals())

const SLUG = 'barbearia-do-ze'
const TENANT = { 'GET /api/tenant': () => ({ body: { id: 't1', slug: SLUG, name: 'B', timezone: 'America/Sao_Paulo' } }) }
const readiness = (body: object) => ({ ...TENANT, 'GET /api/tenant/readiness': () => ({ body }) })
const copyButton = () => screen.getByRole('button', { name: 'Copiar link' })

/** O endereço real não pode estar em lugar nenhum do DOM (texto, href, title, aria-label, oculto). */
function expectMasked() {
  expect(document.body.innerHTML).not.toContain(SLUG)
  expect(screen.getByText('seu-dominio/b/••••••••')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Abrir' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Abrir' })).toBeDisabled()
  expect(copyButton()).toBeDisabled()
}

describe('trava de publicação no painel', () => {
  it('link travado: lista o que falta e não deixa copiar', async () => {
    renderStaff('OWNER', <OnboardingPage />, readiness({ ready: false, missing: ['SERVICES', 'WHATSAPP'] }))
    expect(await screen.findByText('Link ainda não liberado.')).toBeInTheDocument()
    expect(screen.getByText('Cadastrar pelo menos um serviço ou combo')).toBeInTheDocument()
    expect(screen.getByText('Conectar o WhatsApp do estabelecimento')).toBeInTheDocument()
    expect(screen.getByText('3 de 5 concluídos')).toBeInTheDocument()
    expectMasked()
    // o link é o último passo
    expect(document.querySelector('ol')!.lastElementChild).toHaveTextContent('6. Desbloqueie e divulgue o seu link')
    expect(screen.getByRole('link', { name: 'Cadastrar serviços' })).toHaveAttribute('href', '/painel/servicos')
    expect(screen.queryByText(/Google/)).not.toBeInTheDocument()
  })

  it('link liberado: revela o endereço, abre e copia', async () => {
    const user = userEvent.setup()
    const write = vi.spyOn(navigator.clipboard, 'writeText')
    renderStaff('OWNER', <OnboardingPage />, readiness({ ready: true, missing: [] }))
    await screen.findByText(/Link liberado/)
    const url = `${window.location.origin}/b/${SLUG}`
    expect(screen.getByText(url)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Abrir' })).toHaveAttribute('href', url)
    expect(screen.queryByText('seu-dominio/b/••••••••')).not.toBeInTheDocument()
    await user.click(copyButton())
    await waitFor(() => expect(write).toHaveBeenCalledWith(url))
  })

  it('enquanto verifica, o link fica mascarado', async () => {
    renderStaff('OWNER', <OnboardingPage />, readiness({ ready: true, missing: [] }))
    await screen.findByText('Verificando se o link está liberado...')
    expectMasked()
  })

  it('erro na verificação não libera o link nem marca passos', async () => {
    renderStaff('OWNER', <OnboardingPage />, { ...TENANT, 'GET /api/tenant/readiness': () => ({ status: 500, body: { error: 'Erro interno' } }) })
    expect(await screen.findByText('Não foi possível verificar se o link está liberado.')).toBeInTheDocument()
    expect(screen.getByText('Não verificado')).toBeInTheDocument()
    expectMasked()
  })

  it('a tela de ajustes respeita a mesma trava', async () => {
    renderStaff('OWNER', <SettingsPage />, readiness({ ready: false, missing: ['BUSINESS_HOURS'] }))
    expect(await screen.findByText('Informar o horário de funcionamento')).toBeInTheDocument()
    expectMasked()
  })
})
