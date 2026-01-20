# Notes App POC - Implementation Guide

> This guide provides complete documentation for recreating the Notes App monorepo from scratch.

## Tech Stack

| Category | Technology |
|----------|------------|
| **Language** | TypeScript (ESM) |
| **Runtime** | Node.js 20 |
| **Package Manager** | pnpm 10.x |
| **Monorepo Tool** | Turborepo |
| **FP Framework** | Effect-TS |
| **HTTP Framework** | @effect/platform HttpApi |
| **Database ORM** | Drizzle ORM (PostgreSQL) |
| **Lambda Runtime** | @effect-aws/lambda |
| **Bundler** | esbuild |
| **Container** | Docker (distroless) |

---

## Project Structure

```
poc-notes-app/
├── apps/
│   ├── auth/          # Auth Lambda (signup, signin)
│   ├── notes/         # Notes Lambda (CRUD + JWT auth)
│   └── rss/           # RSS Lambda (feed sync + items)
├── packages/
│   └── core/          # Shared domain, services, infrastructure
├── docker-compose.yml # Local Postgres
├── turbo.json         # Turborepo config
├── pnpm-workspace.yaml
└── package.json       # Root scripts
```

---

## 1. Root Configuration

### package.json
```json
{
    "name": "notes-app-monorepo",
    "private": true,
    "type": "module",
    "scripts": {
        "dev": "turbo run dev",
        "build": "turbo run build",
        "test": "turbo run test",
        "typecheck": "turbo run typecheck",
        "db:generate": "pnpm --filter @notes-app/core db:generate",
        "db:migrate": "pnpm --filter @notes-app/core db:migrate",
        "db:studio": "pnpm --filter @notes-app/core db:studio"
    },
    "devDependencies": {
        "@types/node": "^22.19.5",
        "esbuild": "^0.24.2",
        "turbo": "^2.7.4",
        "typescript": "^5.9.3"
    },
    "packageManager": "pnpm@10.27.0"
}
```

### pnpm-workspace.yaml
```yaml
packages:
  - packages/*
  - apps/*

ignoredBuiltDependencies:
  - esbuild
```

### turbo.json
```json
{
    "$schema": "https://turbo.build/schema.json",
    "globalDependencies": ["**/.env.*local"],
    "tasks": {
        "build": {
            "dependsOn": ["^build"],
            "outputs": ["dist/**"]
        },
        "dev": { "cache": false, "persistent": true },
        "test": { "dependsOn": ["^build"], "cache": false },
        "typecheck": { "dependsOn": ["^build"] }
    }
}
```

### docker-compose.yml
```yaml
version: '3.8'

services:
  db:
    image: postgres:15-alpine
    restart: always
    environment:
      POSTGRES_USER: user
      POSTGRES_PASSWORD: password
      POSTGRES_DB: notes_app
    ports:
      - "5432:5432"
    volumes:
      - db-data:/var/lib/postgresql/data

volumes:
  db-data:
```

---

## 2. Core Package (`packages/core`)

### package.json
```json
{
    "name": "@notes-app/core",
    "version": "1.0.0",
    "type": "module",
    "main": "./src/index.ts",
    "types": "./src/index.ts",
    "exports": {
        ".": { "import": "./src/index.ts", "types": "./src/index.ts" },
        "./domain": { "import": "./src/domain/index.ts" },
        "./application": { "import": "./src/application/index.ts" },
        "./infrastructure": { "import": "./src/infrastructure/index.ts" }
    },
    "scripts": {
        "typecheck": "tsc --noEmit",
        "db:generate": "drizzle-kit generate",
        "db:migrate": "drizzle-kit migrate",
        "db:studio": "drizzle-kit studio"
    },
    "dependencies": {
        "@effect/platform": "^0.94.1",
        "@effect/platform-node": "^0.94.2",
        "bcryptjs": "^3.0.3",
        "drizzle-orm": "^0.38.4",
        "effect": "^3.19.14",
        "jsonwebtoken": "^9.0.3",
        "pg": "^8.16.3",
        "rss-parser": "^3.13.0"
    },
    "devDependencies": {
        "@types/bcryptjs": "^3.0.0",
        "@types/jsonwebtoken": "^9.0.10",
        "@types/node": "^22.19.5",
        "@types/pg": "^8.16.0",
        "drizzle-kit": "^0.30.6",
        "typescript": "^5.9.3"
    }
}
```

### Core Architecture

```
packages/core/src/
├── index.ts              # Re-exports all layers
├── domain/               # Domain Layer (Ports)
│   ├── errors.ts         # Tagged error types
│   ├── user.ts           # User schema + UserRepository port
│   ├── note.ts           # Note schema + NoteRepository port
│   └── rss.ts            # RSSFeed/Item schemas + ports
├── application/          # Application Layer (Services)
│   ├── AuthService.ts    # Sign up/in with bcrypt + JWT
│   ├── NoteService.ts    # CRUD operations
│   └── RSSService.ts     # Sync feeds + get items
└── infrastructure/       # Infrastructure Layer (Adapters)
    ├── database/
    │   ├── client.ts     # Database Effect Layer
    │   └── schema.ts     # Drizzle table definitions
    ├── repositories/
    │   ├── UserRepository.ts
    │   ├── NoteRepository.ts
    │   └── RSSRepository.ts
    └── rss/
        └── RSSParser.ts  # rss-parser wrapper
```

---

## 3. Domain Layer Patterns

### Tagged Errors
```typescript
// domain/errors.ts
import { Data } from "effect";

export class DatabaseError extends Data.TaggedError("DatabaseError")<{
    readonly cause: unknown;
}> { }

export class UserAlreadyExists extends Data.TaggedError("UserAlreadyExists")<{
    readonly username: string;
}> { }

export class InvalidCredentials extends Data.TaggedError("InvalidCredentials") { }
```

### Schema + Repository Port
```typescript
// domain/user.ts
import { Schema, Context, Effect } from "effect";

export const User = Schema.Struct({
    id: Schema.Number,
    username: Schema.String,
    password: Schema.String,
    createdAt: Schema.DateFromSelf.annotations({ jsonSchema: { type: "string", format: "date-time" } }),
    updatedAt: Schema.DateFromSelf.annotations({ jsonSchema: { type: "string", format: "date-time" } }),
});
export type User = Schema.Schema.Type<typeof User>;

export const UserInsert = Schema.Struct({
    username: Schema.String,
    password: Schema.String,
});
export type UserInsert = Schema.Schema.Type<typeof UserInsert>;

// Port (interface) - no implementation
export class UserRepository extends Context.Tag("UserRepository")<
    UserRepository,
    {
        readonly create: (user: UserInsert) => Effect.Effect<User, UserAlreadyExists | DatabaseError>;
        readonly findByUsername: (username: string) => Effect.Effect<User | null, DatabaseError>;
        readonly findById: (id: number) => Effect.Effect<User | null, DatabaseError>;
    }
>() { }
```

---

## 4. Application Layer Patterns

### Service Definition + Implementation
```typescript
// application/AuthService.ts
import { Effect, Layer, Context } from "effect";
import { UserRepository, UserInsert, User } from "../domain/user";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

const JWT_SECRET = process.env.JWT_SECRET || "secret";

// Port
export class AuthService extends Context.Tag("AuthService")<
    AuthService,
    {
        readonly signUp: (user: UserInsert) => Effect.Effect<{ token: string; user: User }, UserAlreadyExists | DatabaseError>;
        readonly signIn: (user: UserInsert) => Effect.Effect<{ token: string; user: User }, InvalidCredentials | DatabaseError>;
    }
>() { }

// Adapter (Live implementation)
export const AuthServiceLive = Layer.effect(
    AuthService,
    Effect.gen(function* (_) {
        const userRepo = yield* _(UserRepository); // Dependency injection

        return AuthService.of({
            signUp: (userData) =>
                Effect.gen(function* (_) {
                    const hashedPassword = yield* _(Effect.promise(() => bcrypt.hash(userData.password, 10)));
                    const user = yield* _(userRepo.create({ ...userData, password: hashedPassword }));
                    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '24h' });
                    return { token, user };
                }),
            signIn: (userData) =>
                Effect.gen(function* (_) {
                    const user = yield* _(userRepo.findByUsername(userData.username));
                    if (!user) return yield* _(Effect.fail(new InvalidCredentials()));
                    const isValid = yield* _(Effect.promise(() => bcrypt.compare(userData.password, user.password)));
                    if (!isValid) return yield* _(Effect.fail(new InvalidCredentials()));
                    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '24h' });
                    return { token, user };
                })
        });
    })
);
```

---

## 5. Infrastructure Layer Patterns

### Database Layer
```typescript
// infrastructure/database/client.ts
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';
import { Context, Effect, Layer } from 'effect';

export class Database extends Context.Tag("Database")<
    Database,
    ReturnType<typeof drizzle<typeof schema>>
>() { }

export const DatabaseLive = Layer.effect(
    Database,
    Effect.sync(() => {
        const pool = new pg.Pool({
            connectionString: process.env.DATABASE_URL || "postgres://user:password@localhost:5432/notes_app",
        });
        return drizzle(pool, { schema });
    })
);
```

### Drizzle Schema
```typescript
// infrastructure/database/schema.ts
import { pgTable, serial, text, timestamp, integer } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

export const users = pgTable('users', {
    id: serial('id').primaryKey(),
    username: text('username').notNull().unique(),
    password: text('password').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const notes = pgTable('notes', {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id).notNull(),
    title: text('title').notNull(),
    content: text('content').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rssFeeds = pgTable('rss_feeds', {
    id: serial('id').primaryKey(),
    url: text('url').notNull().unique(),
    name: text('name').notNull(),
    description: text('description').notNull(),
    lastSyncedAt: timestamp('last_synced_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rssItems = pgTable('rss_items', {
    id: serial('id').primaryKey(),
    feedId: integer('feed_id').references(() => rssFeeds.id).notNull(),
    title: text('title').notNull(),
    link: text('link').notNull().unique(),
    description: text('description').notNull(),
    pubDate: text('pub_date').notNull(),
    source: text('source').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
});
```

### Repository Implementation
```typescript
// infrastructure/repositories/UserRepository.ts
import { Effect, Layer } from "effect";
import { Database } from "../database/client";
import { users } from "../database/schema";
import { UserRepository } from "../../domain/user";
import { DatabaseError, UserAlreadyExists } from "../../domain/errors";
import { eq } from "drizzle-orm";

export const UserRepositoryLive = Layer.effect(
    UserRepository,
    Effect.gen(function* (_) {
        const db = yield* _(Database);

        return UserRepository.of({
            create: (user) =>
                Effect.tryPromise({
                    try: async () => {
                        const [newUser] = await db.insert(users).values(user).returning();
                        return newUser;
                    },
                    catch: (error: any) => {
                        if (error.code === '23505') { // Postgres unique violation
                            return new UserAlreadyExists({ username: user.username });
                        }
                        return new DatabaseError({ cause: error });
                    }
                }),
            findByUsername: (username) =>
                Effect.tryPromise({
                    try: async () => {
                        const result = await db.select().from(users).where(eq(users.username, username));
                        return result[0] || null;
                    },
                    catch: (error) => new DatabaseError({ cause: error })
                }),
            findById: (id) =>
                Effect.tryPromise({
                    try: async () => {
                        const result = await db.select().from(users).where(eq(users.id, id));
                        return result[0] || null;
                    },
                    catch: (error) => new DatabaseError({ cause: error })
                })
        });
    })
);
```

---

## 6. Lambda App Pattern (`apps/auth` Example)

### package.json
```json
{
    "name": "@notes-app/auth",
    "version": "1.0.0",
    "type": "module",
    "scripts": {
        "dev": "tsx watch src/index.ts",
        "build": "tsx build.ts",
        "typecheck": "tsc --noEmit"
    },
    "dependencies": {
        "@effect-aws/lambda": "^1.5.1",
        "@effect/platform": "^0.94.1",
        "@effect/platform-node": "^0.94.2",
        "@notes-app/core": "workspace:*",
        "effect": "^3.19.14"
    },
    "devDependencies": {
        "@types/node": "^22.19.5",
        "tsx": "^4.21.0",
        "typescript": "^5.9.3"
    }
}
```

### Entry Point (apps/auth/src/index.ts)
```typescript
import { HttpApi, HttpApiBuilder, HttpApiEndpoint, HttpApiGroup, OpenApi } from "@effect/platform";
import { NodeHttpServer } from "@effect/platform-node";
import { Effect, Layer, Schema } from "effect";
import { createServer } from "node:http";
import { LambdaHandler } from "@effect-aws/lambda";
import {
    DatabaseLive,
    UserRepositoryLive,
    AuthServiceLive,
    AuthService,
    UserInsert
} from "@notes-app/core";

// --- API Definition ---
const AuthResponse = Schema.Struct({
    token: Schema.String,
    user: Schema.Struct({
        id: Schema.Number,
        username: Schema.String,
        createdAt: Schema.Date,
        updatedAt: Schema.Date
    })
});

const AuthGroup = HttpApiGroup.make("auth")
    .add(
        HttpApiEndpoint.post("signUp", "/signup")
            .setPayload(UserInsert)
            .addSuccess(AuthResponse)
            .addError(Schema.String)
    )
    .add(
        HttpApiEndpoint.post("signIn", "/signin")
            .setPayload(UserInsert)
            .addSuccess(AuthResponse)
            .addError(Schema.String)
    );

export const AuthApi = HttpApi.make("auth_api")
    .add(AuthGroup)
    .annotate(OpenApi.Title, "Auth Service API")
    .annotate(OpenApi.Version, "1.0.0");

// --- API Implementation ---
const AuthLive = HttpApiBuilder.group(AuthApi, "auth", (handlers) =>
    handlers
        .handle("signUp", ({ payload }) =>
            Effect.gen(function* (_) {
                const authService = yield* _(AuthService);
                return yield* _(authService.signUp(payload).pipe(
                    Effect.catchAll(e => Effect.fail(e._tag === "UserAlreadyExists" ? "User already exists" : "Database error"))
                ));
            })
        )
        .handle("signIn", ({ payload }) =>
            Effect.gen(function* (_) {
                const authService = yield* _(AuthService);
                return yield* _(authService.signIn(payload).pipe(
                    Effect.catchAll(e => Effect.fail(e._tag === "InvalidCredentials" ? "Invalid credentials" : "Database error"))
                ));
            })
        )
);

// Layer composition - dependency injection
const ApiLive = HttpApiBuilder.api(AuthApi).pipe(
    Layer.provide(AuthLive),
    Layer.provide(AuthServiceLive),
    Layer.provide(UserRepositoryLive),
    Layer.provide(DatabaseLive)
);

// --- Entry Points ---

// AWS Lambda Handler
export const handler = LambdaHandler.fromHttpApi(ApiLive as any);

// Local Dev Server (only in development)
if (process.env.NODE_ENV !== "production") {
    const ServerLive = NodeHttpServer.layer(createServer, { port: 3001 });
    const HttpLive = HttpApiBuilder.serve().pipe(
        Layer.provide(HttpApiBuilder.middlewareOpenApi({ path: "/openapi.json" })),
        Layer.provide(ServerLive),
        Layer.provide(ApiLive)
    );

    Effect.runFork(Layer.launch(HttpLive));
    console.log("Auth Lambda running on http://localhost:3001");
}
```

### Build Script (build.ts)
```typescript
import * as esbuild from "esbuild";

await esbuild.build({
    entryPoints: ["src/index.ts"],
    bundle: true,
    minify: true,
    platform: "node",
    target: "node20",
    format: "esm",
    outfile: "dist/index.js",
    treeShaking: true,
    external: ["pg-native"],
    banner: {
        js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);"
    }
});

console.log("Auth Lambda build complete: dist/index.js");
```

---

## 7. Docker Configuration

### Dockerfile (3-Stage Build)
```dockerfile
# Stage 1: Prune - Generate minimal lockfile for this app
FROM node:20-alpine AS pruner
RUN corepack enable && corepack prepare pnpm@latest --activate
RUN npm install -g turbo
WORKDIR /app
COPY . .
RUN turbo prune --scope=@notes-app/auth --docker

# Stage 2: Builder - Install deps and bundle with esbuild
FROM node:20-alpine AS builder
RUN corepack enable && corepack prepare pnpm@latest --activate
WORKDIR /app
COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --frozen-lockfile
COPY --from=pruner /app/out/full/ .
RUN pnpm --filter @notes-app/auth build

# Stage 3: Runner - Minimal distroless image (~53MB compressed)
FROM gcr.io/distroless/nodejs20-debian12
WORKDIR /app
COPY --from=builder /app/apps/auth/dist/index.js ./index.js
CMD ["index.js"]
```

### Build Commands
```bash
# Build images (run from project root)
docker build -t notes-app-auth:latest -f apps/auth/Dockerfile .
docker build -t notes-app-notes:latest -f apps/notes/Dockerfile .
docker build -t notes-app-rss:latest -f apps/rss/Dockerfile .

# Test (development mode starts HTTP server)
docker run --rm -e NODE_ENV=development -e DATABASE_URL=postgresql://user:password@host.docker.internal:5432/notes_app -p 4001:3001 notes-app-auth:latest
```

---

## 8. Quick Start

```bash
# 1. Install dependencies
pnpm install

# 2. Start Postgres
docker-compose up -d

# 3. Run migrations
pnpm db:migrate

# 4. Start all dev servers
pnpm dev

# Services:
# - Auth: http://localhost:3001
# - Notes: http://localhost:3002
# - RSS: http://localhost:3003
```

---

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgres://user:password@localhost:5432/notes_app` |
| `JWT_SECRET` | Secret for JWT signing | `secret` |
| `NODE_ENV` | Runtime mode | `development` |

---

## Key Patterns Summary

1. **Ports & Adapters**: Domain layer defines interfaces (`Context.Tag`), infrastructure implements them (`Layer.effect`)
2. **Effect Layer DI**: Services declare dependencies via `yield* _(ServiceTag)`, composed via `Layer.provide`
3. **Tagged Errors**: Typed error handling with `Data.TaggedError` enables pattern matching
4. **Schema Validation**: Effect Schema for runtime validation + OpenAPI generation
5. **Lambda + Dev Server**: Same code exports Lambda handler and starts dev server conditionally
