# agenda-web (frontend do MVP)

Interface do sistema de agendamento para barbearias, salões e manicure.
React 19 · TypeScript · Vite · Tailwind CSS 4 · TanStack Query · React Router.
Pensado primeiro para o celular, que é onde o cliente agenda e onde o barbeiro consulta a agenda.

## O que tem

**Link público do estabelecimento** (`/b/<slug>`), com as cores e a logo de cada um:
escolher serviço, profissional (ou "qualquer"), dia e hora; ver se está livre ou os próximos horários;
reservar por 10 minutos, digitar o código recebido por WhatsApp e confirmar.
Em `/b/<slug>/meus-agendamentos` o cliente confirma o celular por código e vê, cancela ou remarca.

**Painel** (`/painel`), para o dono e para os profissionais:

| Tela | Dono | Profissional |
|---|---|---|
| Agenda do dia (concluir, faltou, cancelar, abrir WhatsApp do cliente) | todos os profissionais | só a própria |
| Clientes (nível de faltas, bloquear e desbloquear) | todos | só os atendidos por ele |
| Equipe (cadastrar profissionais, horários, folgas, serviços e preços) | sim | |
| Meus horários (janela de trabalho, folgas e feriados, serviços e preços) | | sim |
| Serviços e combos | sim | |
| Ajustes (dados, cores, regras, horário de funcionamento, link de agendamento) | sim | |
| Primeiros passos (checklist após o cadastro) | sim | |
| Sino de notificações | sim | sim |

## Como rodar

Pré-requisitos: Node.js 20 ou superior e o **backend rodando** em `http://localhost:8080` (veja o README do backend).

```bash
npm install
npm run dev
```

Abra `http://localhost:5173`. O backend já libera essa origem no CORS por padrão.

Para apontar para outra API, copie `.env.example` para `.env` e ajuste `VITE_API_URL`.

### Testando o fluxo completo (backend + frontend)

1. Abra `http://localhost:5173/painel/cadastro` e cadastre o estabelecimento (você entra como dono).
2. Siga a tela **Primeiros passos**: cadastre serviços, depois a equipe.
3. Saia, entre com o e-mail do profissional e, em **Meus horários**, defina horários e serviços com preço.
   (Como o dono não atende, quem atende precisa de um login próprio, com outro e-mail.)
4. Em **Ajustes**, copie o link e abra em outra aba (ou no celular, se estiver na mesma rede, usando o IP do computador).
5. Agende. Com o WhatsApp simulado, o **código de 6 números aparece no log do backend** (`[WhatsApp simulado]`).
6. Volte ao painel: o agendamento aparece na agenda e no sino de notificações.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Confere os tipos e gera o site em `dist/` |
| `npm run preview` | Serve o `dist/` localmente |
| `npm test` | Roda os testes (utilitários e fluxos de tela com a API simulada) |
| `npm run typecheck` | Só confere os tipos |

## Estrutura

```
src/
├── api/          cliente HTTP, tipos do backend, sessão (tokens) e funções por área
├── auth/         login, proteção das rotas do painel
├── components/ui botões, campos, janelas, avisos
├── features/
│   ├── public/   link do cliente: agendar e gerenciar
│   └── admin/    painel: agenda, clientes, equipe, serviços, ajustes
├── lib/          datas no fuso do estabelecimento, dinheiro, cores, feriados, horários
└── test/         testes de fluxo
```

## Como funciona

- **Fuso horário:** todas as datas aparecem no fuso do estabelecimento (`America/Sao_Paulo` por padrão), não no do aparelho.
  A busca de horário envia `AAAA-MM-DDTHH:mm` local, e o backend converte.
- **Tokens:** o painel guarda o token da equipe no navegador (`localStorage`). O cliente do link público guarda um token por estabelecimento,
  válido por 2 horas. Se o servidor responder 401, a sessão é encerrada e a pessoa volta para a tela de entrada.
- **Cores do estabelecimento:** a página pública troca as variáveis CSS `--brand` e `--accent` e escolhe sozinha o texto claro ou escuro para dar contraste.
- **Feriados:** o painel mostra um aviso ao marcar folga em feriado nacional (mesma regra do backend: sem expediente por padrão).

## Para publicar

`npm run build` gera a pasta `dist/`. Como o app é uma SPA, o servidor precisa devolver `index.html` para qualquer rota
(o `nginx.conf` já faz isso). O `Dockerfile` desta pasta será usado na etapa do Docker.
O app tem `manifest.webmanifest`, então dá para "adicionar à tela inicial" no celular. Funcionar offline (service worker) fica para depois.

## Pontos que dependem do backend (anotados para a próxima rodada)

1. **Lembretes configuráveis:** o backend cria lembretes de 24 h e 2 h antes, mas não tem rota para o dono alterar isso. Falta a tela de Ajustes.
2. **Aviso de cancelamento tardio:** a página pública não recebe a antecedência mínima do estabelecimento. Hoje o aviso é genérico
   ("fora da antecedência mínima conta como falta"). Basta o backend incluir `minCancelNoticeMin` na resposta de `/api/public/{slug}`.
3. **Código de verificação:** se o cliente errar o código 5 vezes, ele precisa refazer a reserva. Não há "reenviar código" para uma reserva em andamento.
4. **Dono que também atende:** continua precisando de dois logins com e-mails diferentes (regra do backend).
