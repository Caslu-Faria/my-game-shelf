# my-game-shelf

Monorepo inicial do produto Game Shelf, criado a partir da arquitetura e do roadmap aprovados.

## Estrutura

```text
apps/
  web
  api
  worker

packages/
  contracts
  database
  domain
  ui
  config

docs/
  architecture.md
  library-mvp.md
  roadmap.md
```

## Library MVP

A primeira fatia vertical da biblioteca esta documentada em `docs/library-mvp.md`.
Ela inclui contratos compartilhados, validacoes de dominio, endpoints HTTP em memoria
e uma tela web para adicionar, editar, remover, buscar e filtrar jogos.

## Decisoes iniciais

- monorepo com `npm workspaces`
- backend planejado como modular monolith
- `apps/web` para Next.js
- `apps/api` para API HTTP
- `apps/worker` para jobs assincronos
- `packages/*` para contratos, dominio e configuracao compartilhados

## Banco de dados / Database

- PT-BR: Para monitorar e inspecionar os dados localmente, rode `npm run db:studio --workspace @my-game-shelf/database`. Isso abre o Prisma Studio (interface web) conectado ao banco configurado em `DATABASE_URL`.
- US-EN: To monitor and inspect data locally, run `npm run db:studio --workspace @my-game-shelf/database`. This opens Prisma Studio (a web UI) connected to the database configured via `DATABASE_URL`.

## Integracao com Steam / Steam integration

- PT-BR: A vinculacao com o Steam usa o login oficial via OpenID 2.0 ("Sign in through Steam"). No app, clique em "Connect Steam" para ser redirecionado ao login do Steam; apos confirmar, o seu SteamID64 verificado e salvo na sua conta. Em seguida, use "Sync Steam" para importar os jogos da sua biblioteca Steam (o servidor usa uma `STEAM_API_KEY` propria, configurada no `.env` da API — o usuario nunca precisa informar uma chave). A estante principal (`GET /library/games`) nunca depende do Steam: se a API do Steam estiver fora do ar, a sincronizacao falha de forma isolada (com uma mensagem de erro dispensavel) e o restante da biblioteca continua funcionando normalmente.
- US-EN: Steam linking uses the official "Sign in through Steam" OpenID 2.0 login. In the app, click "Connect Steam" to be redirected to Steam's login; once confirmed, your verified SteamID64 is saved to your account. Then use "Sync Steam" to import your Steam library (the server holds its own `STEAM_API_KEY`, configured in the API's `.env` — the user never has to supply a key). The main shelf (`GET /library/games`) never depends on Steam: if the Steam API is unreachable, the sync fails in isolation (with a dismissible error message) while the rest of the library keeps working normally.

## Proximo passo sugerido

Executar a Fase 0 do roadmap:

1. instalar dependencias do workspace;
2. escolher `NestJS` ou `Fastify` para `apps/api`;
3. adicionar `Prisma`, `PostgreSQL` e `Redis`;
4. configurar autenticacao inicial;
5. ligar CI e validacoes basicas.
