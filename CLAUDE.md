# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Conventions

- Suggest a commmit after every implementation
- Explain your changes after work run
- Document the project in the README.md file after every implementation/work run
- Documentation must be written in PT-BR and US-EN

## Commands

```bash
npm install                # install all workspace dependencies (Node >= 20 required)

# Development
npm run dev:web            # Next.js frontend on http://localhost:3000
npm run dev:api            # API server on http://localhost:3001 (node --watch; loads apps/api/.env)
npm run dev:worker         # worker process (node --watch)

# Database (run from packages/database/ or via --workspace)
npm run db:generate --workspace @my-game-shelf/database   # regenerate Prisma client after schema change
npm run db:push --workspace @my-game-shelf/database       # sync schema to dev.db (non-interactive)
npm run db:migrate --workspace @my-game-shelf/database    # create + apply migration (interactive terminal)
npm run db:migrate:prod --workspace @my-game-shelf/database  # apply migrations in production
npm run db:studio --workspace @my-game-shelf/database      # open Prisma Studio for DB monitoring

# Quality
npm run build              # build all workspaces
npm run typecheck          # TypeScript check across all workspaces
npm run lint               # lint all workspaces (web uses next lint; api/worker are stubs)

# Infrastructure
docker compose -f infra/docker/docker-compose.yml up -d   # start local PostgreSQL + Redis
```

No test runner is configured yet. When tests are added, add a `test` script to the relevant workspace and co-locate `*.test.ts` / `*.test.tsx` files with the code under test.

## Environment variables

`apps/api/.env` is loaded automatically by the API dev script (`node --env-file .env`). Required variables:

| Variable | Dev default | Notes |
|---|---|---|
| `JWT_SECRET` | `dev-secret-change-in-production` | Required at startup; API exits if missing |
| `DATABASE_URL` | computed — `packages/database/dev.db` | Override for PostgreSQL |
| `STEAM_API_KEY` | _(none — obtain from https://steamcommunity.com/dev/apikey)_ | Server-side Steam Web API key; only required to exercise Steam linking/sync, not at startup |
| `API_PUBLIC_URL` | `http://localhost:3001` | API's own public base URL; used as the OpenID `realm`/`return_to` for "Sign in through Steam" |
| `WEB_APP_URL` | `http://localhost:3000` | Frontend base URL; API redirects the browser here after the Steam OpenID callback |

`packages/database/.env` is used by the Prisma CLI only:

| Variable | Dev value |
|---|---|
| `DATABASE_URL` | `file:../dev.db` |

## Architecture

This is an **npm workspaces monorepo**. Applications are in `apps/`, shared code in `packages/`.

### Data flow

```
apps/web  →  @my-game-shelf/contracts  →  apps/api  →  @my-game-shelf/domain
```

- `packages/domain` — single source of truth for entity types (`UserGame`), status values, normalization helpers (`normalizeText`, `normalizeNonNegativeNumber`), and validation (`validateCreateUserGameInput`, `applyUserGameUpdate`, `createUserGame`). Pure TypeScript, no framework deps.
- `packages/contracts` — re-exports domain types as API DTOs (`LibraryGameDto`, `CreateLibraryGameRequest`, etc.). Both the frontend and the API import from here, never from each other.
- `apps/api` — raw Node.js `http` server (no framework). All routing lives in `src/modules/library/libraryRoutes.ts` via `createApiServer()`. Domain logic is never duplicated in the API layer; the routes call domain functions and delegate to `LibraryRepository`.
- `apps/web` — Next.js 16 / React 19. Currently a single `"use client"` page (`app/page.tsx`). Talks to the API via `NEXT_PUBLIC_API_URL` (default `http://localhost:3001`); falls back to in-memory local mode if the API is unavailable.
- `apps/worker` — placeholder for async jobs; not yet implemented.

### Current state

Three modules are implemented:

- **`library`** — full CRUD for games, backed by Prisma (SQLite dev, PostgreSQL prod). `LibraryRepository` in `packages/database` is constructed per-request with the JWT-extracted `userId`.
- **`integrations/steam`** — "Sign in through Steam" via OpenID 2.0: `POST /integrations/steam/login-ticket` mints a short-lived ticket, `GET /integrations/steam/login` redirects the browser to Steam, `GET /integrations/steam/callback` verifies the response (mandatory `check_authentication` server-to-server check) and persists the verified SteamID64 on `User.steamId`. `GET /integrations/steam/status` reports link state. `POST /integrations/steam/import` uses the linked `steamId` plus the server-side `STEAM_API_KEY` to fetch owned games and create library entries, deduplicating by `steamAppId` per user; it 409s if no Steam account is linked yet. The library shelf (`GET /library/games`) never depends on Steam, so it keeps working regardless of Steam connectivity.
- **`auth`** — `POST /auth/register` and `POST /auth/login` issue 7-day JWTs. All `/library/*` and `/integrations/*` routes require `Authorization: Bearer <token>`. `JWT_SECRET` must be set or the API exits at startup.

The `packages/database` package holds the Prisma schema, `LibraryRepository`, and `UserRepository`. The `packages/domain` package remains pure (no Prisma, no JWT).

For production (PostgreSQL): change `provider` in `packages/database/prisma/schema.prisma` to `"postgresql"`, set `DATABASE_URL` to the PostgreSQL connection string, then run `db:generate` and `db:migrate:prod`.

### Planned backend modules

`users`, `catalog`, `progress`, `notes`, `tasks`. Keep controllers thin; business rules belong in `packages/domain` or use-case code, not in route handlers.

## Code style

- **TypeScript strict** (`tsconfig.base.json`) across all packages. `noEmit: true`; the API and worker run via `node --watch src/main.ts` without a compile step during development.
- Workspace package paths are aliased in `tsconfig.base.json` (`@my-game-shelf/domain`, `@my-game-shelf/contracts`, `@my-game-shelf/ui`). Use these import paths, not relative cross-package paths.
- 2-space indentation, double quotes, semicolons, named exports for shared utilities and components.
- `PascalCase` for React components, `camelCase` for variables and functions.

## Commits and PRs

Concise imperative commit subjects (e.g. `Add catalog module scaffold`). PRs should note affected `apps/` or `packages/` paths, commands run, screenshots for visible web changes, and any infra changes. Docker credentials in `infra/docker/docker-compose.yml` are local development defaults only.
