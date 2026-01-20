# Lambda Refactoring Plan

> **Status:** Completed  
> **Created:** 2026-01-20  
> **Last Updated:** 2026-01-20

## Overview

This document outlines the refactoring plan to:
1. Split the monolithic Lambda functions into **1 Lambda per endpoint**
2. Split the `@notes-app/core` package into specialized packages following clean architecture

---

## Current State

### Lambda Architecture
- **3 Lambda apps** handling **9 endpoints** total:
  - `apps/auth` - 2 endpoints (signup, signin)
  - `apps/notes` - 5 endpoints (list, create, get, update, delete)
  - `apps/rss` - 2 endpoints (items, sync)

### Package Structure
- `packages/core` - Contains domain, application, and infrastructure layers combined

---

## Target State

### Lambda Architecture
- **9 Lambda apps**, one per endpoint, organized as nested pnpm packages

| Domain | Target Packages |
|--------|-----------------|
| Auth | `apps/auth/signup`, `apps/auth/signin` |
| Notes | `apps/notes/list`, `apps/notes/create`, `apps/notes/get`, `apps/notes/update`, `apps/notes/delete` |
| RSS | `apps/rss/items`, `apps/rss/sync` |

### Package Structure

| Package | Contents |
|---------|----------|
| `packages/application` | Domain layer (entities, errors, repository interfaces) + Application services |
| `packages/data-storage` | Drizzle client, schema, migrations, repository implementations |
| `packages/adapters` | External service adapters (RSSParser, etc.) |

---

## Detailed Plan

### Phase 1: Create New Package Structure

#### 1.1 Create `packages/application`

```
packages/application/
├── package.json
├── tsconfig.json
└── src/
    ├── index.ts
    ├── domain/
    │   ├── index.ts
    │   ├── errors.ts           # From core/domain
    │   ├── user.ts             # User entity + UserRepository interface
    │   ├── note.ts             # Note entity + NoteRepository interface
    │   └── rss.ts              # RSS entities + RSSRepository interface
    └── services/
        ├── index.ts
        ├── AuthService.ts      # From core/application
        ├── NoteService.ts      # From core/application
        └── RSSService.ts       # From core/application
```

**Dependencies:**
- `effect`
- `@effect/platform`
- `bcryptjs` (for password hashing in AuthService)
- `jsonwebtoken` (for JWT in AuthService)

#### 1.2 Create `packages/data-storage`

```
packages/data-storage/
├── package.json
├── tsconfig.json
├── drizzle.config.ts           # From core
├── drizzle/                    # Migrations from core
└── src/
    ├── index.ts
    ├── client.ts               # Database client Layer
    ├── schema.ts               # Drizzle table definitions
    └── repositories/
        ├── index.ts
        ├── UserRepository.ts   # Implementation
        ├── NoteRepository.ts   # Implementation
        └── RSSRepository.ts    # Implementation
```

**Dependencies:**
- `@notes-app/application` (for repository interfaces)
- `drizzle-orm`
- `pg`
- `effect`

#### 1.3 Create `packages/adapters`

```
packages/adapters/
├── package.json
├── tsconfig.json
└── src/
    ├── index.ts
    └── rss/
        ├── index.ts
        └── RSSParser.ts        # From core/infrastructure/rss
```

**Dependencies:**
- `@notes-app/application` (for RSSParser interface)
- `rss-parser`
- `effect`

---

### Phase 2: Create Individual Lambda Packages

Each Lambda package follows this structure:

```
apps/{domain}/{action}/
├── package.json
├── tsconfig.json
├── Dockerfile
├── build.ts
└── src/
    └── index.ts
```

#### 2.1 Auth Lambdas

| Package | Endpoint | Method | Auth Required |
|---------|----------|--------|---------------|
| `apps/auth/signup` | `/signup` | POST | No |
| `apps/auth/signin` | `/signin` | POST | No |

#### 2.2 Notes Lambdas

| Package | Endpoint | Method | Auth Required |
|---------|----------|--------|---------------|
| `apps/notes/list` | `/` | GET | Yes (JWT) |
| `apps/notes/create` | `/` | POST | Yes (JWT) |
| `apps/notes/get` | `/:id` | GET | Yes (JWT) |
| `apps/notes/update` | `/:id` | PUT | Yes (JWT) |
| `apps/notes/delete` | `/:id` | DELETE | Yes (JWT) |

#### 2.3 RSS Lambdas

| Package | Endpoint | Method | Auth Required |
|---------|----------|--------|---------------|
| `apps/rss/items` | `/` | GET | No |
| `apps/rss/sync` | `/sync` | POST | No |

---

### Phase 3: Update Infrastructure (Terraform)

#### 3.1 Create Lambda Configuration (Dynamic Approach)

Replace explicit Lambda definitions with a dynamic `for_each` approach.

**New file: `infra/lambdas.tf`**

```hcl
locals {
  lambdas = {
    "auth-signup" = {
      memory     = 256
      timeout    = 30
      env_vars   = ["DATABASE_URL", "JWT_SECRET"]
    }
    "auth-signin" = {
      memory     = 256
      timeout    = 30
      env_vars   = ["DATABASE_URL", "JWT_SECRET"]
    }
    "notes-list" = {
      memory     = 256
      timeout    = 30
      env_vars   = ["DATABASE_URL", "JWT_SECRET"]
    }
    "notes-create" = {
      memory     = 256
      timeout    = 30
      env_vars   = ["DATABASE_URL", "JWT_SECRET"]
    }
    "notes-get" = {
      memory     = 256
      timeout    = 30
      env_vars   = ["DATABASE_URL", "JWT_SECRET"]
    }
    "notes-update" = {
      memory     = 256
      timeout    = 30
      env_vars   = ["DATABASE_URL", "JWT_SECRET"]
    }
    "notes-delete" = {
      memory     = 256
      timeout    = 30
      env_vars   = ["DATABASE_URL", "JWT_SECRET"]
    }
    "rss-items" = {
      memory     = 256
      timeout    = 30
      env_vars   = ["DATABASE_URL"]
    }
    "rss-sync" = {
      memory     = 256
      timeout    = 60
      env_vars   = ["DATABASE_URL"]
    }
  }
}
```

#### 3.2 Dynamic ECR Repositories

```hcl
resource "aws_ecr_repository" "lambdas" {
  for_each             = local.lambdas
  name                 = "notes-app/${each.key}"
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecr_lifecycle_policy" "cleanup" {
  for_each   = local.lambdas
  repository = aws_ecr_repository.lambdas[each.key].name

  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep last 5 images"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 5
      }
      action = { type = "expire" }
    }]
  })
}
```

#### 3.3 Dynamic Lambda Functions

```hcl
resource "aws_lambda_function" "lambdas" {
  for_each      = local.lambdas
  function_name = "notes-app-${each.key}-${var.environment}"
  role          = aws_iam_role.lambda_exec.arn
  package_type  = "Image"
  image_uri     = "${aws_ecr_repository.lambdas[each.key].repository_url}:latest"
  timeout       = each.value.timeout
  memory_size   = each.value.memory

  environment {
    variables = merge(
      { NODE_ENV = "production" },
      contains(each.value.env_vars, "DATABASE_URL") ? { DATABASE_URL = var.database_url } : {},
      contains(each.value.env_vars, "JWT_SECRET") ? { JWT_SECRET = var.jwt_secret } : {}
    )
  }

  depends_on = [aws_ecr_repository.lambdas]
}

resource "aws_lambda_function_url" "lambdas" {
  for_each           = local.lambdas
  function_name      = aws_lambda_function.lambdas[each.key].function_name
  authorization_type = "NONE"
}
```

#### 3.4 Dynamic Outputs

```hcl
output "lambda_function_urls" {
  value = {
    for key, _ in local.lambdas : key => aws_lambda_function_url.lambdas[key].function_url
  }
}

output "ecr_repository_urls" {
  value = {
    for key, _ in local.lambdas : key => aws_ecr_repository.lambdas[key].repository_url
  }
}
```

---

### Phase 4: Update Build & Dev Tooling

#### 4.1 Update `pnpm-workspace.yaml`

```yaml
packages:
  - "packages/*"
  - "apps/*/*"    # Changed from apps/* to support nesting
```

#### 4.2 Update `turbo.json`

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    },
    "typecheck": {
      "dependsOn": ["^typecheck"]
    },
    "test": {
      "dependsOn": ["^build"]
    }
  }
}
```

#### 4.3 Update Root `package.json` Scripts

```json
{
  "scripts": {
    "build": "turbo run build",
    "build:packages": "turbo run build --filter='./packages/*'",
    "build:lambdas": "turbo run build --filter='./apps/*/*'",
    "dev": "turbo run dev",
    "dev:auth": "turbo run dev --filter='./apps/auth/*'",
    "dev:notes": "turbo run dev --filter='./apps/notes/*'",
    "dev:rss": "turbo run dev --filter='./apps/rss/*'",
    "typecheck": "turbo run typecheck",
    "test": "turbo run test"
  }
}
```

---

### Phase 5: Migration & Cleanup

1. Migrate all code to new packages
2. Update all imports across Lambda apps
3. Test each Lambda individually
4. Remove old packages:
   - `packages/core`
   - `apps/auth`
   - `apps/notes`
   - `apps/rss`
5. Update README documentation

---

## Dependency Graph

```
┌─────────────────────────────────────────────────────────────┐
│                      Lambda Apps                             │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐           │
│  │ auth/signup │ │ notes/list  │ │ rss/sync    │  ...      │
│  └──────┬──────┘ └──────┬──────┘ └──────┬──────┘           │
└─────────┼───────────────┼───────────────┼───────────────────┘
          │               │               │
          ▼               ▼               ▼
┌─────────────────────────────────────────────────────────────┐
│                     packages/application                     │
│  ┌─────────────────┐  ┌─────────────────────────────┐       │
│  │ domain/         │  │ services/                    │       │
│  │ - entities      │◄─│ - AuthService               │       │
│  │ - errors        │  │ - NoteService               │       │
│  │ - repo ifaces   │  │ - RSSService                │       │
│  └─────────────────┘  └─────────────────────────────┘       │
└────────────────────────────┬────────────────────────────────┘
                             │
          ┌──────────────────┼──────────────────┐
          ▼                  ▼                  ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│ packages/       │ │ packages/       │ │ packages/       │
│ data-storage    │ │ adapters        │ │ (future)        │
│ - drizzle       │ │ - RSSParser     │ │                 │
│ - repos impl    │ │ - ...           │ │                 │
└─────────────────┘ └─────────────────┘ └─────────────────┘
```

---

## Task Checklist

### Phase 1: Package Structure
- [x] 1.1 Create `packages/application` package structure
- [x] 1.2 Create `packages/data-storage` package structure
- [x] 1.3 Create `packages/adapters` package structure
- [x] 1.4 Migrate domain layer to `packages/application`
- [x] 1.5 Migrate services to `packages/application`
- [x] 1.6 Migrate Drizzle setup to `packages/data-storage`
- [x] 1.7 Migrate repository implementations to `packages/data-storage`
- [x] 1.8 Migrate RSSParser to `packages/adapters`

### Phase 2: Lambda Packages
- [x] 2.1 Create `apps/auth/signup` Lambda package
- [x] 2.2 Create `apps/auth/signin` Lambda package
- [x] 2.3 Create `apps/notes/list` Lambda package
- [x] 2.4 Create `apps/notes/create` Lambda package
- [x] 2.5 Create `apps/notes/get` Lambda package
- [x] 2.6 Create `apps/notes/update` Lambda package
- [x] 2.7 Create `apps/notes/delete` Lambda package
- [x] 2.8 Create `apps/rss/items` Lambda package
- [x] 2.9 Create `apps/rss/sync` Lambda package

### Phase 3: Infrastructure
- [x] 3.1 Create `infra/lambdas.tf` with Lambda configuration
- [x] 3.2 Update `infra/ecr.tf` with dynamic ECR repositories
- [x] 3.3 Update `infra/lambda.tf` with dynamic Lambda functions
- [x] 3.4 Update Terraform outputs

### Phase 4: Tooling
- [x] 4.1 Update `pnpm-workspace.yaml`
- [x] 4.2 Update `turbo.json`
- [x] 4.3 Update root `package.json` scripts

### Phase 5: Migration & Cleanup
- [x] 5.1 Test all Lambdas locally (typecheck passed)
- [x] 5.2 Remove old `packages/core`
- [x] 5.3 Remove old `apps/auth`, `apps/notes`, `apps/rss`
- [x] 5.4 Update README documentation

---

## Notes

- Each Lambda will have its own Dockerfile for container image builds
- The `@effect-aws/lambda` handler pattern (`LambdaHandler.fromHttpApi()`) remains the same
- JWT authentication middleware will be shared via `packages/application`
- Local development can still use `@effect/platform-node` HTTP server per Lambda
- **Effect Pattern**: Using modern Effect patterns with `Effect.Service` class-based approach (not legacy `Context.Tag` + adapter pattern)
