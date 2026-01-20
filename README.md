# Notes App Monorepo

A serverless Notes App API built with **Node.js**, **Effect**, **Drizzle ORM**, and **AWS Lambda**.

This project uses a monorepo structure managed by [Turbo](https://turbo.build/) and [pnpm](https://pnpm.io/).

## Features

- **Authentication**: JWT-based Sign-up and Sign-in
- **Notes**: CRUD operations for user notes (protected by JWT)
- **RSS Feeds**: Sync and retrieve news from Australian sources
- **Architecture**: Domain-Driven Design (DDD) with Clean Architecture
- **Serverless**: 9 individual Lambda functions (1 per endpoint) using `@effect-aws/lambda`

## Tech Stack

- **Runtime**: Node.js
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Effect System**: [Effect](https://effect.website) (Platform, Schema, HttpApi)
- **Database**: PostgreSQL
- **ORM**: [Drizzle ORM](https://orm.drizzle.team)
- **Infrastructure**: Terraform (AWS ECR, Lambda)
- **Build Tool**: [Turbo](https://turbo.build/) + [esbuild](https://esbuild.github.io/)

## Project Structure

```
├── apps/
│   ├── auth/
│   │   ├── signup/     # POST /signup
│   │   └── signin/     # POST /signin
│   ├── notes/
│   │   ├── list/       # GET /          (JWT required)
│   │   ├── create/     # POST /         (JWT required)
│   │   ├── get/        # GET /:id       (JWT required)
│   │   ├── update/     # PUT /:id       (JWT required)
│   │   └── delete/     # DELETE /:id    (JWT required)
│   └── rss/
│       ├── items/      # GET /
│       └── sync/       # POST /sync
├── packages/
│   ├── application/    # Domain layer + Application services
│   ├── persistence/    # Drizzle ORM, schema, repositories
│   └── adapters/       # External service integrations (RSS parser)
├── infra/              # Terraform Infrastructure code
└── docker-compose.yml  # Local PostgreSQL database
```

### Packages

| Package | Description |
|---------|-------------|
| `@notes-app/application` | Domain entities, errors, repository interfaces, and application services (AuthService, NoteService, RSSService) |
| `@notes-app/persistence` | Drizzle ORM client, schema definitions, migrations, and repository implementations |
| `@notes-app/adapters` | External service adapters (RSSParser) |

### Lambda Functions

| Function | Endpoint | Method | Auth | Port (Dev) |
|----------|----------|--------|------|------------|
| `auth-signup` | `/signup` | POST | No | 3001 |
| `auth-signin` | `/signin` | POST | No | 3002 |
| `notes-list` | `/` | GET | JWT | 3003 |
| `notes-create` | `/` | POST | JWT | 3004 |
| `notes-get` | `/:id` | GET | JWT | 3005 |
| `notes-update` | `/:id` | PUT | JWT | 3006 |
| `notes-delete` | `/:id` | DELETE | JWT | 3007 |
| `rss-items` | `/` | GET | No | 3008 |
| `rss-sync` | `/sync` | POST | No | 3009 |

## Setup & Development

### Prerequisites

- [Node.js](https://nodejs.org/) (v20+)
- [pnpm](https://pnpm.io/) (v9+)
- [Docker](https://www.docker.com/)

### Installation

1. Install dependencies:
   ```bash
   pnpm install
   ```

2. Start the local database:
   ```bash
   docker-compose up -d
   ```

3. Run database migrations:
   ```bash
   pnpm db:generate
   pnpm db:migrate
   ```

### Running Locally

Start all Lambda functions:
```bash
pnpm dev
```

Or start by domain group:
```bash
pnpm dev:auth    # Start auth lambdas (ports 3001-3002)
pnpm dev:notes   # Start notes lambdas (ports 3003-3007)
pnpm dev:rss     # Start rss lambdas (ports 3008-3009)
```

### Building

Build all packages and lambdas:
```bash
pnpm build
```

Build specific groups:
```bash
pnpm build:packages  # Build shared packages only
pnpm build:lambdas   # Build lambda functions only
```

### Type Checking

```bash
pnpm typecheck
```

## Database Management

Database schemas and migrations are managed within `@notes-app/persistence`.

| Command | Description |
|---------|-------------|
| `pnpm db:generate` | Generate new migrations from schema changes |
| `pnpm db:migrate` | Apply pending migrations |
| `pnpm db:studio` | Open Drizzle Studio (browser-based DB viewer) |

## API Usage

### Authentication

**Sign Up:**
```bash
curl -X POST http://localhost:3001/signup \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "password": "password123"}'
```

**Sign In:**
```bash
curl -X POST http://localhost:3002/signin \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "password": "password123"}'
```

### Notes (requires JWT)

```bash
# List notes
curl http://localhost:3003/ \
  -H "Authorization: Bearer <token>"

# Create note
curl -X POST http://localhost:3004/ \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"title": "My Note", "content": "Note content"}'

# Get note
curl http://localhost:3005/note-id \
  -H "Authorization: Bearer <token>"

# Update note
curl -X PUT http://localhost:3006/note-id \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"title": "Updated Title"}'

# Delete note
curl -X DELETE http://localhost:3007/note-id \
  -H "Authorization: Bearer <token>"
```

### RSS Feeds

```bash
# Get RSS items
curl http://localhost:3008/

# Sync RSS feeds
curl -X POST http://localhost:3009/sync
```

## Deployment

The infrastructure is defined in the `infra/` directory using Terraform with a dynamic `for_each` approach for all 9 Lambda functions.

1. Navigate to the infra directory:
   ```bash
   cd infra
   ```

2. Initialize and apply Terraform:
   ```bash
   terraform init
   terraform apply
   ```

### Infrastructure Resources

- **ECR Repositories**: One per Lambda function for container images
- **Lambda Functions**: 9 functions with configurable memory/timeout
- **Lambda Function URLs**: Public HTTP endpoints for each function

## Architecture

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
│                   packages/application                       │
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
│ packages/       │ │ packages/       │ │                 │
│ persistence     │ │ adapters        │ │ (future pkgs)   │
│ - drizzle       │ │ - RSSParser     │ │                 │
│ - repos impl    │ │                 │ │                 │
└─────────────────┘ └─────────────────┘ └─────────────────┘
```

## Testing

Run tests across the workspace:

```bash
pnpm test
```
