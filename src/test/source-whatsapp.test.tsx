import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgendaSourceSection } from '../domains/admin/AgendaSource'
import { OnboardingPage } from '../domains/admin/OnboardingPage'
import { RotationPanel } from '../domains/admin/RotationPanel'
import { SettingsPage } from '../domains/admin/SettingsPage'
import { TeamPage } from '../domains/admin/TeamPage'
import { WhatsAppSection } from '../domains/admin/WhatsAppSection'
import { renderStaff } from './helpers'

afterEach(() => vi.unstubAllGlobals())

// ---- Fonte da agenda. No renderStaff o usuário logado é o profissional p1.
const source = (source: string, extra: object = {}) => ({
  professionalId: 'p1', source, eligible: source !== 'NONE', googleConnected: source === 'GOOGLE',
  internalDeclaredAt: source === 'INTERNAL' ? '2027-01-10T15:31:40Z' : null, internalDeclaredBy: source === 'INTERNAL' ? 'u1' : null, ...extra,
})
const SRC = 'GET /api/professionals/p1/agenda-source'
const INTERNAL = '/api/professionals/p1/agenda-source/internal'
const pro = (id: string, displayName: string, agendaSource: string, active = true) =>
  ({ id, userId: `u-${id}`, displayName, email: null, bufferMin: 0, slotStepMin: 30, active, commissionPercent: 40, agendaSource })

describe('fonte da agenda', () => {
  it('sem fonte: avisa que está fora do link e oferece as duas opções', async () => {
    renderStaff('PROFESSIONAL', <AgendaSourceSection id="p1" />, { [SRC]: () => ({ body: source('NONE') }) })
    expect(await screen.findByText('Inelegível')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(/não aparece no link público/)
    expect(screen.getByRole('button', { name: 'Conectar Google Agenda' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Uso somente a agenda interna' })).toBeInTheDocument()
  })

  it('declaração interna pede confirmação com o aviso antes de gravar', async () => {
    const user = userEvent.setup()
    let current = source('NONE')
    const calls = renderStaff('OWNER', <AgendaSourceSection id="p1" />, {
      [SRC]: () => ({ body: current }),
      [`PUT ${INTERNAL}`]: () => { current = source('INTERNAL'); return { body: current } },
    })
    await user.click(await screen.findByRole('button', { name: 'Uso somente a agenda interna' }))
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText(/não bloqueiam horários/)).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'PUT')).toBe(false)
    await user.click(dialog.getByRole('button', { name: 'Confirmo, uso somente a Temlina' }))
    expect(await screen.findByText('Somente agenda interna da Temlina')).toBeInTheDocument()
    expect(screen.getByText('Elegível')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'PUT')?.path).toBe(INTERNAL)
  })

  it('Google conectado: não oferece a declaração interna', async () => {
    renderStaff('PROFESSIONAL', <AgendaSourceSection id="p1" />, { [SRC]: () => ({ body: source('GOOGLE') }) })
    expect(await screen.findByText('Google Agenda conectado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Desconectar Google Agenda' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Uso somente a agenda interna' })).not.toBeInTheDocument()
  })

  it('dono vendo outro profissional não conecta nem desconecta o Google dele', async () => {
    renderStaff('OWNER', <AgendaSourceSection id="p2" />, { 'GET /api/professionals/p2/agenda-source': () => ({ body: source('GOOGLE') }) })
    expect(await screen.findByText(/Só o próprio profissional desconecta o Google/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Google/ })).not.toBeInTheDocument()
  })

  it('409 ao declarar explica que precisa desconectar o Google', async () => {
    const user = userEvent.setup()
    renderStaff('OWNER', <AgendaSourceSection id="p1" />, {
      [SRC]: () => ({ body: source('NONE') }),
      [`PUT ${INTERNAL}`]: () => ({ status: 409, body: { error: 'Conflito' } }),
    })
    await user.click(await screen.findByRole('button', { name: 'Uso somente a agenda interna' }))
    await user.click(screen.getByRole('button', { name: 'Confirmo, uso somente a Temlina' }))
    expect(await screen.findByText(/Desconecte o Google antes de declarar a agenda interna/)).toBeInTheDocument()
  })

  it('revogar a declaração pede confirmação e volta a ficar sem fonte', async () => {
    const user = userEvent.setup()
    let current = source('INTERNAL')
    const calls = renderStaff('OWNER', <AgendaSourceSection id="p1" />, {
      [SRC]: () => ({ body: current }),
      [`DELETE ${INTERNAL}`]: () => { current = source('NONE'); return { body: current } },
    })
    await user.click(await screen.findByRole('button', { name: 'Revogar declaração' }))
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Revogar' }))
    expect(await screen.findByText('Nenhuma agenda definida')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'DELETE' && c.path === INTERNAL)).toBe(true)
  })

  it('equipe mostra selo e motivo de cada profissional', async () => {
    renderStaff('OWNER', <TeamPage />, {
      'GET /api/professionals': () => ({ body: [pro('a', 'Ana', 'GOOGLE'), pro('b', 'Caio', 'NONE'), pro('c', 'Dora', 'INTERNAL', false)] }),
      'GET /api/auth/managers': () => ({ body: [] }),
    })
    const row = async (name: string) => (await screen.findByText(name)).closest('li')!
    expect(within(await row('Ana')).getByText('Elegível')).toBeInTheDocument()
    expect(await row('Ana')).toHaveTextContent('Google Agenda conectado')
    expect(within(await row('Caio')).getByText('Inelegível')).toBeInTheDocument()
    expect(await row('Caio')).toHaveTextContent('Fora do link público: nenhuma agenda definida.')
    expect(await row('Dora')).toHaveTextContent('Inelegível')
  })

  it('rodízio marca quem não recebe e por quê', async () => {
    const row = { active: true, entryCredit: 0, pendingHolds: 0, lastTurnAt: null, turns: 0 }
    renderStaff('OWNER', <RotationPanel />, {
      'GET /api/rotation': () => ({ body: [
        { ...row, position: 1, professionalId: 'a', professionalName: 'Ana', eligible: true, next: true },
        { ...row, position: 2, professionalId: 'b', professionalName: 'Caio', eligible: false, next: false },
      ] }),
    })
    const caio = (await screen.findByText('Caio')).closest('li')!
    expect(within(caio).getByText('Inelegível')).toBeInTheDocument()
    expect(caio).toHaveTextContent(/Sem agenda definida/)
    expect(within(screen.getByText('Ana').closest('li')!).getByText('Elegível')).toBeInTheDocument()
  })

  it('onboarding aponta os profissionais sem fonte e mantém o link mascarado', async () => {
    renderStaff('OWNER', <OnboardingPage />, {
      'GET /api/tenant': () => ({ body: { id: 't1', slug: 'barbearia-do-ze', name: 'B', timezone: 'America/Sao_Paulo' } }),
      'GET /api/tenant/readiness': () => ({ body: { ready: false, missing: ['PROFESSIONAL_SETUP', 'WHATSAPP'] } }),
      'GET /api/professionals': () => ({ body: [pro('a', 'Ana', 'GOOGLE'), pro('b', 'Caio', 'NONE')] }),
    })
    expect(await screen.findByRole('link', { name: 'Caio' })).toHaveAttribute('href', '/painel/equipe/b')
    expect(screen.queryByRole('link', { name: 'Ana' })).not.toBeInTheDocument()
    expect(await screen.findByText('Link ainda não liberado.')).toBeInTheDocument()
    expect(screen.getByText('Conectar o WhatsApp do estabelecimento')).toBeInTheDocument()
    expect(screen.getByText('seu-dominio/b/••••••••')).toBeInTheDocument()
    expect(document.body.innerHTML).not.toContain('barbearia-do-ze')
    expect(screen.getByRole('button', { name: 'Copiar link' })).toBeDisabled()
  })
})

// ---- WhatsApp
const WA = 'GET /api/integrations/whatsapp'
const SIGNUP = { appId: '123', configId: '456', graphApiVersion: 'v21.0' }
const wa = (extra: object = {}) => ({
  status: 'NOT_CONNECTED', mode: 'REAL', active: false, simulated: false, wabaId: null, phoneNumberId: null,
  displayPhoneNumber: null, businessId: null, connectedAt: null, lastError: null, signup: SIGNUP, ...extra,
})
const CONNECTED = wa({ status: 'CONNECTED', active: true, wabaId: '111', phoneNumberId: '222', businessId: '333', displayPhoneNumber: '+55 11 4000-0000' })
const template = (key: string, status: string) => ({ key, name: key.toLowerCase(), language: 'pt_BR', category: 'UTILITY', status, lastError: null, checkedAt: null })
const TEMPLATES = 'GET /api/integrations/whatsapp/templates'

// o SDK é carregado uma vez por página: o mesmo objeto vale para todos os testes
const login = vi.fn()
const FB = { init: vi.fn(), login }
/** Simula a janela da Meta: evento com os ids e, depois, o código temporário. */
function metaFinishes() {
  login.mockImplementation((callback: (r: object) => void) => {
    window.dispatchEvent(new MessageEvent('message', {
      origin: 'https://www.facebook.com',
      data: JSON.stringify({ type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH', data: { waba_id: '111', phone_number_id: '222', business_id: '333' } }),
    }))
    callback({ authResponse: { code: 'codigo-temporario' } })
  })
}
beforeEach(() => { login.mockReset(); vi.stubGlobal('FB', FB) })

describe('WhatsApp do estabelecimento', () => {
  it('desconectado: oferece conectar, e os Ajustes não têm mais o campo manual', async () => {
    renderStaff('OWNER', <SettingsPage />, { [WA]: () => ({ body: wa() }) })
    expect(await screen.findByRole('button', { name: 'Conectar WhatsApp' })).toBeInTheDocument()
    expect(screen.getByText('Não conectado')).toBeInTheDocument()
    expect(screen.queryByLabelText(/ID da Meta/)).not.toBeInTheDocument()
    // o jargão da Meta fica só dentro da área assistida, recolhida
    screen.getByText('Conexão assistida (piloto)').closest('details')!.remove()
    expect(document.body.innerHTML).not.toMatch(/WABA|phoneNumberId/)
  })

  it('conectar abre o fluxo da Meta e envia o código e os ids', async () => {
    const user = userEvent.setup()
    metaFinishes()
    const calls = renderStaff('OWNER', <WhatsAppSection />, {
      [WA]: () => ({ body: wa() }),
      'POST /api/integrations/whatsapp/connect': () => ({ body: CONNECTED }),
      [TEMPLATES]: () => ({ body: [] }),
    })
    await user.click(await screen.findByRole('button', { name: 'Conectar WhatsApp' }))
    expect(await screen.findByText('+55 11 4000-0000')).toBeInTheDocument()
    expect(screen.getByText('Conectado')).toBeInTheDocument()
    expect(login.mock.calls[0][1]).toMatchObject({ config_id: '456', response_type: 'code' })
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ code: 'codigo-temporario', wabaId: '111', phoneNumberId: '222', businessId: '333' })
    expect(document.body.innerHTML).not.toContain('codigo-temporario')
  })

  it('janela da Meta fechada sem concluir: erro claro, nada é enviado e o resto dos Ajustes segue de pé', async () => {
    const user = userEvent.setup()
    login.mockImplementation((callback: (r: object) => void) => callback({ authResponse: null }))
    const calls = renderStaff('OWNER', <SettingsPage />, { [WA]: () => ({ body: wa() }) })
    await user.click(await screen.findByRole('button', { name: 'Conectar WhatsApp' }))
    expect(await screen.findByText(/A conexão não foi concluída/)).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
    expect(screen.getByRole('button', { name: 'Conectar WhatsApp' })).toBeEnabled()
    expect(screen.getByRole('heading', { name: 'Horário de funcionamento' })).toBeInTheDocument()
  })

  it('falha ao consultar a situação não derruba os Ajustes', async () => {
    renderStaff('OWNER', <SettingsPage />, { [WA]: () => ({ status: 500, body: { error: 'Erro interno' } }) })
    expect(await screen.findByText('Erro interno')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Dados do estabelecimento' })).toBeInTheDocument()
  })

  it('erro: mostra o motivo e tenta de novo sem refazer o fluxo da Meta', async () => {
    const user = userEvent.setup()
    const calls = renderStaff('OWNER', <WhatsAppSection />, {
      [WA]: () => ({ body: wa({ status: 'ERROR', phoneNumberId: '222', lastError: 'A Meta recusou o registro do número' }) }),
      'POST /api/integrations/whatsapp/reconnect': () => ({ body: CONNECTED }),
      [TEMPLATES]: () => ({ body: [] }),
    })
    expect(await screen.findByText(/Motivo: A Meta recusou o registro do número/)).toBeInTheDocument()
    expect(screen.getByText('Erro na conexão')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reconectar WhatsApp' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByText('Conectado')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')).toMatchObject({ path: '/api/integrations/whatsapp/reconnect', body: undefined })
    expect(login).not.toHaveBeenCalled()
  })

  it('recusa da Meta ao conectar mostra a mensagem do backend', async () => {
    const user = userEvent.setup()
    metaFinishes()
    renderStaff('OWNER', <WhatsAppSection />, {
      [WA]: () => ({ body: wa() }),
      'POST /api/integrations/whatsapp/connect': () => ({ status: 409, body: { error: 'Este número já está conectado a outro estabelecimento' } }),
    })
    await user.click(await screen.findByRole('button', { name: 'Conectar WhatsApp' }))
    expect(await screen.findByText('Este número já está conectado a outro estabelecimento')).toBeInTheDocument()
  })

  it('conectado: mostra os modelos e sincroniza', async () => {
    const user = userEvent.setup()
    const calls = renderStaff('OWNER', <WhatsAppSection />, {
      [WA]: () => ({ body: CONNECTED }),
      [TEMPLATES]: () => ({ body: [template('AGENDAMENTO_CONFIRMADO', 'APPROVED'), template('LEMBRETE', 'PENDING')] }),
      'POST /api/integrations/whatsapp/templates/sync': () => ({ body: [template('AGENDAMENTO_CONFIRMADO', 'APPROVED'), template('LEMBRETE', 'APPROVED')] }),
    })
    expect(await screen.findByText('1 de 2 aprovados')).toBeInTheDocument()
    expect(screen.getByText('agendamento confirmado')).toBeInTheDocument()
    expect(screen.getByText('Em análise')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Conectar WhatsApp/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Atualizar modelos' }))
    expect(await screen.findByText('2 de 2 aprovados')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST' && c.path.endsWith('/templates/sync'))).toBe(true)
  })

  it('desconectar pede confirmação', async () => {
    const user = userEvent.setup()
    const calls = renderStaff('OWNER', <WhatsAppSection />, {
      [WA]: () => ({ body: CONNECTED }),
      [TEMPLATES]: () => ({ body: [] }),
      'DELETE /api/integrations/whatsapp': () => ({ body: wa({ status: 'DISCONNECTED' }) }),
    })
    await user.click(await screen.findByRole('button', { name: 'Desconectar' }))
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desconectar' }))
    expect(await screen.findByRole('button', { name: 'Reconectar WhatsApp' })).toBeInTheDocument()
    expect(screen.getByText('Não conectado')).toBeInTheDocument()
  })

  it('modo simulado fica evidente e conecta sem abrir a Meta', async () => {
    const user = userEvent.setup()
    const calls = renderStaff('OWNER', <WhatsAppSection />, {
      [WA]: () => ({ body: wa({ mode: 'SIMULATED', signup: { appId: null, configId: null, graphApiVersion: 'v21.0' } }) }),
      'POST /api/integrations/whatsapp/connect': () => ({ body: wa({ mode: 'SIMULATED', status: 'CONNECTED', active: true, simulated: true, phoneNumberId: '1' }) }),
      [TEMPLATES]: () => ({ body: [template('LEMBRETE', 'SIMULATED')] }),
    })
    expect(await screen.findByText('Modo simulado')).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent(/nenhuma mensagem é enviada de verdade/)
    await user.click(screen.getByRole('button', { name: 'Conectar WhatsApp' }))
    expect(await screen.findByText('Simulado')).toBeInTheDocument()
    expect(login).not.toHaveBeenCalled()
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ wabaId: expect.stringMatching(/^\d+$/), phoneNumberId: expect.stringMatching(/^\d+$/) })
  })

  it('Meta não configurada: avisa e não oferece conectar', async () => {
    renderStaff('OWNER', <WhatsAppSection />, { [WA]: () => ({ body: wa({ mode: 'UNAVAILABLE', signup: null }) }) })
    expect(await screen.findByText(/ainda não está disponível neste ambiente/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Conectar WhatsApp' })).not.toBeInTheDocument()
  })

  it('gerente vê a situação, mas não conecta', async () => {
    renderStaff('MANAGER', <WhatsAppSection />, { [WA]: () => ({ body: wa() }) })
    expect(await screen.findByText('Só o dono pode conectar pela Meta ou desconectar o WhatsApp.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Conectar WhatsApp' })).not.toBeInTheDocument()
  })
})

describe('conexão assistida (piloto)', () => {
  const MANUAL = 'POST /api/integrations/whatsapp/manual'
  const TOKEN = 'EAAGtoken-secreto-1234567890'
  const manual = (extra: object = {}) => ({ ...CONNECTED, source: 'MANUAL', webhookError: null, ...extra })
  const area = () => screen.queryByText('Conexão assistida (piloto)')
  async function fill(user: ReturnType<typeof userEvent.setup>, optional = false) {
    await user.click(await screen.findByText('Conexão assistida (piloto)'))
    await user.type(screen.getByLabelText('ID da conta do WhatsApp Business (WABA ID)'), '111')
    await user.type(screen.getByLabelText('ID do número (Phone number ID)'), '222')
    await user.type(screen.getByLabelText('Token de acesso'), TOKEN)
    if (optional) {
      await user.type(screen.getByLabelText('Número exibido (opcional)'), '+55 11 4000-0000')
      await user.type(screen.getByLabelText('ID da empresa na Meta (opcional)'), '333')
      await user.type(screen.getByLabelText('PIN de 6 dígitos (opcional)'), '123456')
    }
  }
  const secretsCleared = () => {
    expect(screen.getByLabelText('Token de acesso')).toHaveValue('')
    expect(screen.getByLabelText('PIN de 6 dígitos (opcional)')).toHaveValue('')
    expect(document.body.innerHTML).not.toContain(TOKEN)
  }

  it('fica recolhida, abaixo do Embedded Signup, com token e PIN em campo de senha', async () => {
    renderStaff('OWNER', <WhatsAppSection />, { [WA]: () => ({ body: wa() }) })
    const main = await screen.findByRole('button', { name: 'Conectar WhatsApp' })
    expect(area()!.closest('details')).not.toHaveAttribute('open')
    expect(main.compareDocumentPosition(area()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByLabelText('Token de acesso')).toHaveAttribute('type', 'password')
    expect(screen.getByLabelText('PIN de 6 dígitos (opcional)')).toHaveAttribute('type', 'password')
  })

  it('sucesso: envia os dados, limpa token e PIN, não guarda nem loga, mostra a origem manual', async () => {
    const user = userEvent.setup()
    const store = vi.spyOn(Storage.prototype, 'setItem')
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m))
    const calls = renderStaff('OWNER', <WhatsAppSection />, {
      [WA]: () => ({ body: wa() }), [MANUAL]: () => ({ body: manual() }), [TEMPLATES]: () => ({ body: [] }),
    })
    await fill(user, true)
    await user.click(screen.getByRole('button', { name: 'Conectar com estes dados' }))
    expect(await screen.findByText('Assistida/manual')).toBeInTheDocument()
    expect(screen.getByText('Conectado')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      wabaId: '111', phoneNumberId: '222', accessToken: TOKEN, displayPhoneNumber: '+55 11 4000-0000', businessId: '333', pin: '123456',
    })
    secretsCleared()
    expect(JSON.stringify([store.mock.calls, logs.map((l) => l.mock.calls)])).not.toMatch(/secreto|123456/)
    vi.restoreAllMocks()
  })

  it('erro: mensagem simples sem o token, e token e PIN limpos', async () => {
    const user = userEvent.setup()
    const calls = renderStaff('MANAGER', <WhatsAppSection />, {
      [WA]: () => ({ body: wa() }),
      [MANUAL]: () => ({ status: 502, body: { error: `A Meta recusou o token ${TOKEN}` } }),
    })
    await fill(user)
    await user.type(screen.getByLabelText('PIN de 6 dígitos (opcional)'), '123456')
    await user.click(screen.getByRole('button', { name: 'Conectar com estes dados' }))
    expect(await screen.findByText(/Não foi possível conectar. A Meta recusou o token/)).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ wabaId: '111', phoneNumberId: '222', accessToken: TOKEN, pin: '123456' })
    secretsCleared()
    expect(screen.getByLabelText('ID da conta do WhatsApp Business (WABA ID)')).toHaveValue('111')
  })

  it('origem Embedded Signup também aparece', async () => {
    renderStaff('OWNER', <WhatsAppSection />, { [WA]: () => ({ body: manual({ source: 'EMBEDDED_SIGNUP' }) }), [TEMPLATES]: () => ({ body: [] }) })
    expect(await screen.findByText('Embedded Signup')).toBeInTheDocument()
  })

  it('webhookError: avisa, deixa substituir e o dono tenta assinar de novo pelo reconnect', async () => {
    const user = userEvent.setup()
    const calls = renderStaff('OWNER', <WhatsAppSection />, {
      [WA]: () => ({ body: manual({ webhookError: 'Permissão insuficiente' }) }), [TEMPLATES]: () => ({ body: [] }),
      'POST /api/integrations/whatsapp/reconnect': () => ({ body: manual() }),
    })
    expect(await screen.findByText(/mensagens podem sair, mas as respostas dos clientes e o robô podem não chegar/)).toHaveTextContent('Permissão insuficiente')
    expect(screen.getByRole('button', { name: 'Substituir conexão' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar assinatura de novo' }))
    await vi.waitFor(() => expect(screen.queryByText(/podem não chegar/)).not.toBeInTheDocument())
    expect(calls.find((c) => c.method === 'POST')).toMatchObject({ path: '/api/integrations/whatsapp/reconnect', body: undefined })
  })

  it('gerente vê o aviso e a área assistida, sem o botão de reassinar (só dono)', async () => {
    renderStaff('MANAGER', <WhatsAppSection />, { [WA]: () => ({ body: manual({ webhookError: 'x' }) }), [TEMPLATES]: () => ({ body: [] }) })
    expect(await screen.findByText(/podem não chegar/)).toBeInTheDocument()
    expect(area()).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tentar assinatura de novo' })).not.toBeInTheDocument()
  })

  it('profissional não vê a área; ambiente indisponível também não', async () => {
    renderStaff('PROFESSIONAL', <WhatsAppSection />, { [WA]: () => ({ body: wa() }) })
    await screen.findByText(/Só o dono pode conectar/)
    expect(area()).not.toBeInTheDocument()
    cleanup()
    renderStaff('OWNER', <WhatsAppSection />, { [WA]: () => ({ body: wa({ mode: 'UNAVAILABLE', signup: null }) }) })
    await screen.findByText(/ainda não está disponível/)
    expect(area()).not.toBeInTheDocument()
  })
})
