# Serverless Monorepo Architecture Plan (Docker + Terraform)

## Goal Description
Restructure the Notes App POC into a **pnpm monorepo**. Each module (Auth, Notes, RSS) will be packaged as a **Docker Container**, optimized and tree-shaken using **esbuild**. Infrastructure (ECR, Lambda) will be provisioned via **Terraform**.

## User Review Required
> [!IMPORTANT]
> **Optimization Strategy**: To guarantee **zero unused code**, we will configure the apps to import from the **TypeScript source** of `packages/core`, not built files. `esbuild` in the app will trace the exact import graph (e.g., `import { AuthService } from '@notes-app/core'`) and include *only* `AuthService` and its direct dependencies. `NoteService`, `RSSService`, and unused utilities will be completely dropped from the bundle. The final Docker image will contain **one single .js file** and NO `node_modules` (except native extensions if any).

## Proposed Architecture

### Directory Structure

```text
.
├── package.json (root)
├── pnpm-workspace.yaml
├── turbo.json
├── packages/
│   └── core/                 # Shared Logic
│       ├── package.json      # "main": "./src/index.ts" (for internal bundling)
│       ├── src/
│       │   ├── services/
│       │   │   ├── AuthService.ts
│       │   │   ├── RSSService.ts  # Will NOT be included in Auth Lambda
│       │   │   └── ...
│       └── tsup.config.ts    # (Optional) only if publishing
├── apps/
│   ├── auth/
│   │   ├── package.json
│   │   ├── src/index.ts
│   │   ├── build.ts          # esbuild config
│   │   └── Dockerfile        # Multistage
│   ├── notes/
│   └── rss/
└── infra/
    ├── main.tf
    ├── ecr.tf
    ├── lambda.tf
    └── modules/
```

### 1. Build & Packaging Strategy (Optimized)

We will use a **Multistage Dockerfile** combined with **esbuild bundling**.

**Step 1: Prune**
Use `turbo prune` to generate a lockfile for *only* the specific app (e.g., auth) and its internal deps.
```dockerfile
# Stage: Prune
FROM node:20-alpine AS pruner
WORKDIR /app
COPY . .
RUN npx turbo prune --scope=@notes-app/auth --docker
```

**Step 2: Build & Bundle**
Install deps and run `esbuild`.
```dockerfile
# Stage: Builder
FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY --from=pruner /app/out/full/ .
# Build Command: uses esbuild to bundle EVERYTHING into dist/index.js
# --bundle --minify --platform=node --target=node20 --external:better-sqlite3
RUN pnpm run build
```

**Step 3: Runner (Tiny Image)**
Copy *only* the bundled file.
```dockerfile
# Stage: Runner
FROM gcr.io/distroless/nodejs20-debian11
WORKDIR /app
COPY --from=builder /app/apps/auth/dist/index.js ./index.js
CMD ["index.js"]
```

### 2. Infrastructure (Terraform)
*Unchanged from previous plan.*

## Migration Steps

1.  **Setup Monorepo**: `pnpm init`, `pnpm-workspace.yaml`.
2.  **Extract Core**: Move `src/{domain,application,infrastructure}` to `packages/core`.
    -   *Crucial*: Set `packages/core/package.json` to point `main` to `./src/index.ts` so `esbuild` sees TS source.
3.  **Create Apps**: Setup `apps/*`.
4.  **Configure esbuild**: Create a shared `esbuild` config or script in each app that sets `bundle: true` and `treeShaking: true`.
5.  **Dockerize**: Implement the multistage Dockerfile.
6.  **Verify Size**: Build `apps/auth` and check `dist/index.js` size. It should be small and free of `RSSService`.
7.  **Terraform**: Deploy.

## Verification Plan

### Manual Verification
-   **Tree-Shaking Check**: Open `dist/index.js` for `apps/auth` and search for strings related to `RSSService`. They should NOT be present.
-   **Size Check**: Measure Docker image size (should be <100MB, mostly base image).
-   **Deploy**: Terraform apply.
