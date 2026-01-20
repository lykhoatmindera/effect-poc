# Notes App Monorepo

A serverless Notes App API built with **Node.js**, **Effect**, **Drizzle ORM**, and **AWS Lambda**.

This project uses a monorepo structure managed by [Turbo](https://turbo.build/) and [pnpm](https://pnpm.io/).

## Features

- **Authentication**: JWT-based Sign-up and Sign-in (`apps/auth`).
- **Notes**: CRUD operations for user notes (`apps/notes`).
- **RSS Feeds**: Sync and retrieve news from Australian sources (`apps/rss`).
- **Architecture**: Domain-Driven Design (DDD) with Clean Architecture, organized into isolated Lambda functions.
- **Serverless**: Deployed as AWS Lambda functions using `@effect-aws/lambda`.

## Tech Stack

- **Runtime**: Node.js
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Effect System**: [Effect](https://effect.website) (Platform, Schema, SQL)
- **Database**: PostgreSQL
- **ORM**: [Drizzle ORM](https://orm.drizzle.team)
- **Infrastructure**: Terraform (AWS ECR, Lambda)
- **Build Tool**: [Turbo](https://turbo.build/)

## Project Structure

```
├── apps/
│   ├── auth/    # Authentication Lambda
│   ├── notes/   # Notes Management Lambda
│   └── rss/     # RSS Feed Lambda
├── packages/
│   └── core/    # Shared Domain, Application, and Infrastructure logic
├── infra/       # Terraform Infrastructure code
└── docker-compose.yml # Local PostgreSQL database
```

## Setup & Development

### Prerequisites

- [Node.js](https://nodejs.org/)
- [pnpm](https://pnpm.io/)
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

4. Start development servers:
   ```bash
   pnpm dev
   ```
   This command starts all applications (`auth`, `notes`, `rss`) in watch mode using `tsx`.

## Database Management

Database schemas and migrations are managed within `@notes-app/core`.

- **Generate Migrations**: `pnpm db:generate`
- **Run Migrations**: `pnpm db:migrate`
- **Drizzle Studio**: `pnpm db:studio` (View DB data in browser)

## Deployment

The infrastructure is defined in the `infra/` directory using Terraform.

1. Navigate to the infra directory:
   ```bash
   cd infra
   ```

2. Initialize and apply Terraform:
   ```bash
   terraform init
   terraform apply
   ```

## Testing

Run tests across the workspace:

```bash
pnpm test
```
