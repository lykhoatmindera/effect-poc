# Notes App API

A Notes App API built with Bun, Hono, Effect, Drizzle ORM, and PostgreSQL.

## Features

- **Authentication**: User Sign-up and Sign-in (JWT).
- **Notes**: Create, Read, Update, Delete notes.
- **RSS Feeds**: Automatically sync and retrieve latest news from Australian sources (News.com.au, ABC News, 9News).
- **Architecture**: Domain-Driven Design (DDD) with Clean Architecture.

## Tech Stack

- **Runtime**: [Bun](https://bun.sh)
- **Framework**: [Hono](https://hono.dev)
- **Effect System**: [Effect](https://effect.website)
- **ORM**: [Drizzle ORM](https://orm.drizzle.team)
- **Database**: PostgreSQL (via Docker Compose)

## Setup

1. **Install Dependencies**:
   ```bash
   bun install
   ```

2. **Start Database**:
   ```bash
   docker-compose up -d
   ```

3. **Run Migrations**:
   ```bash
   bun run db:generate
   bun run db:migrate
   ```

4. **Start Server**:
   ```bash
   bun dev
   ```

## API Endpoints

- `POST /auth/signup`: Create a new account.
- `POST /auth/signin`: Log in.
- `GET /notes`: List user notes.
- `POST /notes`: Create a note.
- `GET /notes/:id`: Get a specific note.
- `DELETE /notes/:id`: Delete a note.
- `GET /rss`: Get latest RSS items.
- `POST /rss/sync`: Force sync RSS feeds.

## Testing

```bash
bun test
```
