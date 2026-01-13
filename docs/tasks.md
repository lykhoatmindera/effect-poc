# Project Tasks & Progress

## Completed

- [x] **Project Setup**:
  - [x] Initialize Bun project.
  - [x] Configure TypeScript and Drizzle.
  - [x] Setup PostgreSQL with Docker Compose.

- [x] **Domain Layer**:
  - [x] Define Users, Notes, and RSS Domain Models (Schema & Types).
  - [x] Define Domain Errors using Effect Data.taggedError.
  - [x] Define Repository Interfaces.

- [x] **Infrastructure Layer**:
  - [x] Database Schema (Drizzle).
  - [x] Database Connection Client (Effect Layer).
  - [x] Implement User, Note, and RSS Repositories.
  - [x] Implement RSS Parser.

- [x] **Application Layer**:
  - [x] Auth Service (Sign Up, Sign In).
  - [x] Note Service (CRUD).
  - [x] RSS Service (Sync, Fetch).

- [x] **Interface Layer**:
  - [x] Setup Hono Server.
  - [x] Implement Auth Routes (/auth/signup, /auth/signin).
  - [x] Implement Note Routes (/notes).
  - [x] Implement RSS Routes (/rss).
  - [x] Setup Auth Middleware.

## In Progress / Todo

- [ ] **Refactoring & Cleanup**:
  - [ ] Standardize imports (remove .js extensions).
  - [ ] Fix TypeScript errors in Service layers.
  - [ ] Ensure consistent Error handling.

- [ ] **Testing**:
  - [ ] Write Unit Tests for Services.
  - [ ] Write E2E Tests for API endpoints.
  - [ ] Mock RSS responses for testing.

- [ ] **Documentation**:
  - [x] Create README.md.
  - [x] Create this tasks file.
  - [x] Create Technical Proposal (`docs/tech-proposal.md`).
