# agenda-web (frontend do MVP)

Interface do sistema de agendamento para barbearias, salões e manicure.
React 19 · TypeScript · Vite · Tailwind CSS 4 · TanStack Query · React Router.
Pensado primeiro para o celular, que é onde o cliente agenda e onde o barbeiro consulta a agenda.

## O que tem

**Link público do estabelecimento** (`/b/<slug>`), com as cores e a logo de cada um:
escolher serviço, profissional (ou "qualquer") e um horário livre no calendário (só quando o link está liberado);
reservar por 10 minutos, digitar o código recebido por WhatsApp e confirmar.
Em `/b/<slug>/meus-agendamentos` o cliente confirma o celular por código e vê, cancela ou remarca.

**Painel** (`/painel`), para o dono e para os profissionais:

| Tela | Dono | Profissional |
|---|---|---|
| Agenda do dia (concluir com pagamento, confirmar pendente, faltou, cancelar, WhatsApp) | todos os profissionais; corrige pagamento | só a própria; não corrige pago |
| Financeiro (recebido, partes, ticket médio, por profissional e forma) | todos, com filtro | só o próprio |
| Comissão de cada profissional (Equipe → Perfil) | dono edita; gerente só vê | |
| Rodízio: fila, contadores e próximo (Equipe → Rodízio) | sim | |
| Sumidos (Clientes → Sumidos): chamar no WhatsApp, marcar contatado, não chamar mais | todos; libera quem pediu para não ser chamado | só quem atendeu; não libera |
| Clientes (ficha com histórico e gasto, faltas, bloquear e desbloquear) | todos | só os atendidos por ele |
| Equipe (cadastrar profissionais, horários, folgas, serviços e preços) | sim | |
| Meus horários (janela de trabalho, folgas e feriados, serviços e preços) | | sim |
| Serviços e combos | sim | |
| Ajustes (dados, cores, regras, horário de funcionamento, link de agendamento) | sim | |
| Primeiros passos (checklist após o cadastro) | sim | |
| Sino de notificações | sim | sim |

## Como rodar

Pré-requisitos: Node.js 22.22 ou superior e o **backend rodando** em `http://localhost:8080` (veja o README do backend).

```bash
npm install
npm run dev
```

Abra `http://localhost:5173`. O backend já libera essa origem no CORS por padrão.

Para apontar o desenvolvimento para outra API, copie `.env.example` para `.env` e ajuste `VITE_API_URL`.

### Testando o fluxo completo (backend + frontend)

1. Abra `http://localhost:5173/painel/cadastro` e cadastre o estabelecimento (você entra como dono).
2. Siga a tela **Primeiros passos**: cadastre serviços, depois a equipe.
3. Saia, entre com o e-mail do profissional e, em **Meus horários**, defina horários e serviços com preço.
   (Se o dono também atende, use **Eu também atendo** na tela Equipe: o login é o mesmo.)
4. Em **Ajustes**, copie o link e abra em outra aba (ou no celular, se estiver na mesma rede, usando o IP do computador).
5. Agende. Com o WhatsApp simulado, o **código de 6 números aparece no log do backend** (`[WhatsApp simulado]`).
6. Volte ao painel: o agendamento aparece na agenda e no sino de notificações.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Confere os tipos e gera o site em `dist/` |
| `npm run preview` | Serve o `dist/` localmente, com `/api` repassado para `localhost:8080` |
| `npm test` | Roda os testes (utilitários e fluxos de tela com a API simulada) |
| `npm run typecheck` | Só confere os tipos |

## Estrutura

```
src/
├── api/          cliente HTTP, tipos do backend, sessão e funções por área
├── auth/         login, proteção das rotas do painel
├── components/ui botões, campos, janelas, avisos
├── domains/
│   ├── public/   link do cliente: agendar e gerenciar
│   └── admin/    painel: agenda, clientes, equipe, serviços, ajustes
├── lib/          datas no fuso do estabelecimento, dinheiro, cores, feriados, horários
└── test/         testes de fluxo
```

## Como funciona

- **Fuso horário:** todas as datas aparecem no fuso do estabelecimento (`America/Sao_Paulo` por padrão), não no do aparelho.
  A reserva envia `AAAA-MM-DDTHH:mm` local, e o backend converte.
- **Sessão:** cookie `HttpOnly` gravado pela API (equipe: 12 h; cliente do link público: 2 h, um por estabelecimento).
  O front não lê nem guarda token: pergunta quem está logado em `/api/auth/me` e `/api/public/{slug}/me`, e sai pelas rotas `logout`.
  Se o servidor responder 401, volta para o login (ou para o pedido de celular). Contrato: `docs/contrato-sessao-cookie.md` no agenda-api.
- **Mesma origem:** o navegador sempre chama `/api` no próprio endereço do site (nginx em produção, proxy do Vite no dev e no preview).
  Esse endereço precisa estar em `CORS_ORIGINS` ou `FRONTEND_URL` no backend, senão `POST`/`PUT`/`DELETE` voltam 403.
- **Cores do estabelecimento:** a página pública troca as variáveis CSS `--brand` e `--accent` e escolhe sozinha o texto claro ou escuro para dar contraste.
- **Feriados:** o painel mostra um aviso ao marcar folga em feriado nacional (mesma regra do backend: sem expediente por padrão).

## Variáveis públicas

São gravadas no JavaScript no momento do build e qualquer visitante consegue ler. **Nunca coloque segredo nelas.**

| Variável | Quando vale | Para que serve |
|---|---|---|
| `VITE_API_URL` | só `npm run dev` e `preview` (padrão `http://localhost:8080`) | para onde o Vite repassa `/api`. O navegador não usa este valor |
| `VITE_ERROR_REPORT_URL` | build (opcional) | recebe os erros que derrubam a tela: `POST` com corpo JSON enviado como `text/plain` (`message`, `stack`, `componentStack`, `path`, `at`). Use `https`, sem query string. Vazio = não envia |

O container aceita ainda, em tempo de execução, `API_UPSTREAM` (padrão `http://api:8080`): o endereço do backend
visto de dentro do container, sem barra no final.

## Publicar com Docker

A imagem serve o site com nginx sem root na porta **8080**, repassa `/api/` ao backend e responde `/healthz`.

```bash
docker build -t agenda-web .
# opcional: --build-arg VITE_ERROR_REPORT_URL=https://coletor.example/erros
```

Junto do backend de produção (`agenda-api/deploy/docker-compose.prod.yml`, que cria a rede `agenda_edge` com o serviço `api`):

```bash
docker run -d --name agenda-web --restart unless-stopped \
  --network agenda_edge -p 127.0.0.1:8081:8080 agenda-web
```

Com o backend rodando direto na máquina (Docker Desktop):

```bash
docker run -d --name agenda-web -p 8081:8080 -e API_UPSTREAM=http://host.docker.internal:8080 agenda-web
```

Conferir:

```bash
curl -i http://localhost:8081/healthz                    # 200 ok
curl -i http://localhost:8081/painel                     # index.html, Cache-Control: no-cache
curl -i http://localhost:8081/api/public/nao-existe      # 404 {"error":"..."} vindo do backend
curl -i -X POST http://localhost:8081/api/auth/login -H 'Content-Type: application/json' -d '{'   # 400 {"error":"..."}
```

Em produção, o proxy HTTPS da máquina aponta o domínio para `127.0.0.1:8081` e envia `Host`, `X-Forwarded-Proto`
e `X-Forwarded-For`. No backend, `FRONTEND_URL` e `CORS_ORIGINS` devem ser esse domínio.

## CI

O GitHub Actions (`.github/workflows/ci.yml`) roda `npm ci`, typecheck, testes e build em cada PR e push na `main`.

O app tem `manifest.webmanifest`, então dá para "adicionar à tela inicial" no celular. Funcionar offline (service worker) fica para depois.
