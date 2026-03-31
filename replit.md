# Workspace

## Overview

pnpm workspace monorepo usando TypeScript. Bot de Discord para o servidor "Diario da França" — gerenciamento de filas de partidas pagas via PIX.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5 (api-server)
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Discord**: discord.js v14

## Structure

```text
artifacts-monorepo/
├── artifacts/
│   ├── api-server/         # Express API server
│   └── discord-bot/        # Bot do Discord — Diario da França
├── lib/
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Discord Bot — Diario da França

### Workflow
- **Workflow name:** `Discord Bot - Diario da França`
- **Command:** `pnpm --filter @workspace/discord-bot run dev`

### Secrets / Env Vars
- `DISCORD_TOKEN` — Token do bot (secret)
- `DISCORD_GUILD_ID` — ID do servidor Discord (env var, shared)
- `DATABASE_URL` — PostgreSQL connection string (auto-provisionado)

### Comandos do Bot

| Comando | Permissão | Descrição |
|---------|-----------|-----------|
| `/painel` | Owner | Painel dos mediadores com botões de fila |
| `/fila` | Owner | Cria mensagem de fila com botões Entrar/Sair |
| `/dashboard` | Owner | Painel de controle dos mediadores |
| `/suporte` | Owner | Painel de tickets de suporte |
| `/mute [canal]` | Mediador | Muta canal |
| `/desmute [canal]` | Mediador | Desmuta canal |
| `/sala` | Mediador | Envia ID e senha da sala |
| `/partida [canal]` | Mediador | Cria canal de partida manualmente |
| `/remover [user] [canal]` | Suporte/Mediador | Remove jogador da fila |
| `/help` | Todos | Lista de comandos |

### Lógica de Filas
- Fila máxima: 40 jogadores
- Ao atingir 40, canal de partida criado automaticamente em "Sua Partida"
- Saída da fila = perda da vaga e do pagamento
- PIX Copia e Cola gerado automaticamente com chave do mediador

### Role IDs
- Owner: `1488291968344657980`
- Mediador: `1488292284968468590`
- Suporte: `1488292384847691796`
- Membro: `1488292485938548817`

### Database Schema
- `mediator_configs` — Configurações de PIX/e-mail dos mediadores
- `mediator_assignments` — Qual mediador está em qual fila
- `queues` — Filas ativas por canal
- `queue_players` — Jogadores em cada fila
- `support_tickets` — Tickets de suporte abertos

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`. The root `tsconfig.json` lists all packages as project references.

## Root Scripts

- `pnpm run build` — runs `typecheck` first, then recursively runs `build` in all packages
- `pnpm run typecheck` — runs `tsc --build --emitDeclarationOnly` using project references
- `pnpm --filter @workspace/db run push` — push schema changes to DB
