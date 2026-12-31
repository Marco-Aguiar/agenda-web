import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { request } from '../api/client'
import { ErrorBoundary } from '../components/ErrorBoundary'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

const respond = (status: number, body: string) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })))

describe('erro da API', () => {
  it.each([
    [400, 'Requisição inválida'],
    [404, 'Não encontrado'],
    [405, 'Método não permitido'],
    [500, 'Erro interno. Tente novamente em instantes'],
  ])('%i: usa a mensagem de {"error"}', async (status, message) => {
    respond(status, JSON.stringify({ error: message }))
    await expect(request('/api/x')).rejects.toMatchObject({ status, message })
  })

  it('403 em texto puro (bloqueio de CORS) vira aviso amigável', async () => {
    respond(403, 'Invalid CORS request')
    await expect(request('/api/x')).rejects.toMatchObject({ status: 403, message: 'Acesso bloqueado. Recarregue a página e tente de novo.' })
  })

  it('corpo que não é JSON (ex.: 502 do proxy) vira mensagem genérica', async () => {
    respond(502, '<html>Bad Gateway</html>')
    await expect(request('/api/x')).rejects.toMatchObject({ status: 502, message: 'Algo deu errado (código 502). Tente novamente.' })
  })
})

function Boom(): never {
  throw new Error('detalhe-interno')
}

function crash() {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response())
  vi.stubGlobal('fetch', fetchMock)
  render(<ErrorBoundary><Boom /></ErrorBoundary>)
  return fetchMock
}

describe('ErrorBoundary', () => {
  it('mostra tela amigável, sem detalhe técnico, e não envia nada sem a variável', () => {
    vi.stubEnv('VITE_ERROR_REPORT_URL', '')
    const fetchMock = crash()
    expect(screen.getByRole('button', { name: 'Recarregar' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('detalhe-interno')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('com a variável, envia o erro sem a query da URL', () => {
    vi.stubEnv('VITE_ERROR_REPORT_URL', 'https://erros.example/coletar')
    window.history.pushState({}, '', '/painel/resetar-senha?token=abc')
    const fetchMock = crash()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://erros.example/coletar')
    expect(JSON.parse(String(init.body))).toMatchObject({ message: 'detalhe-interno', path: '/painel/resetar-senha' })
    expect(String(init.body)).not.toContain('abc')
    window.history.pushState({}, '', '/')
  })
})
