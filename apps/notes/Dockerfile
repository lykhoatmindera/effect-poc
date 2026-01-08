# Stage 1: Prune - Generate minimal lockfile for this app
FROM node:20-alpine AS pruner
RUN corepack enable && corepack prepare pnpm@latest --activate
RUN npm install -g turbo
WORKDIR /app
COPY . .
RUN turbo prune --scope=@notes-app/notes --docker

# Stage 2: Builder - Install deps and bundle with esbuild
FROM node:20-alpine AS builder
RUN corepack enable && corepack prepare pnpm@latest --activate
WORKDIR /app

# Copy pruned lockfile and package.json files
COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --frozen-lockfile

# Copy source and build
COPY --from=pruner /app/out/full/ .
RUN pnpm --filter @notes-app/notes build

# Stage 3: Runner - Minimal distroless image
FROM gcr.io/distroless/nodejs20-debian12
WORKDIR /app
COPY --from=builder /app/apps/notes/dist/index.js ./index.js
CMD ["index.js"]
