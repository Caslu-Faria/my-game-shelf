# Proximos passos / Next steps

> PT-BR: Lista de tarefas para planejar as proximas tres iniciativas: paginacao, filtros e redesign.
> US-EN: Task list for planning the next three initiatives: pagination, filters, and redesign.

## 1. Paginacao / Pagination

- [ ] PT-BR: Definir estrategia (offset/limit simples vs. cursor) para `GET /library/games`.
      US-EN: Decide the pagination strategy (simple offset/limit vs. cursor) for `GET /library/games`.
- [ ] PT-BR: Adicionar query params (`page`, `pageSize` ou `cursor`) na API e retornar metadados (`total`, `hasMore`).
      US-EN: Add query params (`page`, `pageSize`, or `cursor`) to the API and return metadata (`total`, `hasMore`).
- [ ] PT-BR: Criar novo DTO em `packages/contracts` (ex.: `LibraryGamePageResponse`) em vez de reusar `LibraryGameListResponse`.
      US-EN: Add a new DTO in `packages/contracts` (e.g. `LibraryGamePageResponse`) instead of reusing `LibraryGameListResponse`.
- [ ] PT-BR: Atualizar `LibraryRepository.list()` (`packages/database`) para aplicar `skip`/`take` no Prisma.
      US-EN: Update `LibraryRepository.list()` (`packages/database`) to apply Prisma `skip`/`take`.
- [ ] PT-BR: Adicionar controles de paginacao na UI (`apps/web/app/page.tsx`) e buscar apenas a pagina atual.
      US-EN: Add pagination controls in the UI (`apps/web/app/page.tsx`) and fetch only the current page.

## 2. Filtros / Filters

- [ ] PT-BR: Hoje os filtros (`status`, busca por titulo/plataforma) sao client-side sobre a lista inteira ja carregada — decidir se passam a ser server-side (necessario junto com paginacao).
      US-EN: Filters (`status`, title/platform search) are currently client-side over the whole loaded list — decide whether to move them server-side (required once pagination lands).
- [ ] PT-BR: Estender `GET /library/games` com query params (`status`, `platform`, `q`) combinaveis com paginacao.
      US-EN: Extend `GET /library/games` with query params (`status`, `platform`, `q`) combinable with pagination.
- [ ] PT-BR: Validar/normalizar os filtros no `packages/domain` (reaproveitar `normalizeText` se aplicavel).
      US-EN: Validate/normalize filters in `packages/domain` (reuse `normalizeText` where applicable).
- [ ] PT-BR: Avaliar filtros adicionais (faixa de horas jogadas, ordenacao) conforme feedback de uso.
      US-EN: Evaluate additional filters (hours-played range, sorting) based on usage feedback.

## 3. Redesign

- [ ] PT-BR: Levantar com o usuario as referencias visuais/objetivos do redesign antes de implementar.
      US-EN: Gather visual references/goals for the redesign with the user before implementing.
- [ ] PT-BR: Avaliar se o redesign muda apenas estilos ou tambem a estrutura de componentes de `apps/web`.
      US-EN: Determine whether the redesign changes styling only or also `apps/web`'s component structure.
- [ ] PT-BR: Considerar acessibilidade e responsividade como parte do escopo do redesign.
      US-EN: Treat accessibility and responsiveness as part of the redesign scope.
- [ ] PT-BR: Definir se o redesign acontece antes ou depois de paginacao/filtros (pode afetar o layout do `Shelf`).
      US-EN: Decide whether the redesign happens before or after pagination/filters (it may affect the `Shelf` layout).
