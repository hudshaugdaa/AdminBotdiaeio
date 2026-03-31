FROM node:20-alpine

RUN apk add --no-cache python3 make g++ && \
    npm install -g pnpm@9

WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY tsconfig.base.json ./
COPY lib/db/package.json ./lib/db/
COPY lib/db/tsconfig.json ./lib/db/
COPY artifacts/discord-bot/package.json ./artifacts/discord-bot/

RUN pnpm install --frozen-lockfile --ignore-scripts

COPY lib/db/src ./lib/db/src
COPY artifacts/discord-bot/src ./artifacts/discord-bot/src

ENV NODE_ENV=production

CMD ["pnpm", "--filter", "@workspace/discord-bot", "run", "start"]
