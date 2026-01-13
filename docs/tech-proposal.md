# Tech Proposal: SEC Integration Layer

## 1. Overview

This document outlines the technical proposal for the **SEC Integration Layer**. This layer will run on AWS Lambda.

## 2. Requirements

-   Integration Layer must run on **AWS Lambda**.
-   Architecture must be decoupled to allow independent scaling and deployment of components.

## 3. Reviewed Approaches

### A. Server Framework / Library

| Option | Cold Start | Footprint | DX / Boilerplate |
| :--- | :--- | :--- | :--- |
| Nest.js | Slow | Heavy | High boilerplate, good structure |
| Fastify | Fast | Small | Low boilerplate |
| Hono | Fastest | Smallest | Minimal boilerplate |
| Effect Platform | Fast | Small | Medium, native Effect integration |

**Nest.js**: A full-featured framework providing a solid architectural foundation. However, its significant cold start time on Lambda and verbose module system introduce overhead that may not be justified for this use case.

**Fastify & Hono**: High-performance, lightweight web frameworks ideal for serverless. Hono is generally more performant in Lambda due to its smaller bundle size.

**Effect Platform**: An HTTP server framework with native support for Effect services and first-class AWS Lambda support via [effect-aws](https://effect-aws.website/). A strong contender if the application logic is already built with Effect.

> **Personal Note**: Nest.js offers excellent, well-defined architecture and documentation, but the amount of boilerplate is hard to justify. A native Node.js module approach with a lightweight DI system (like Effect's `Layer`) might be a better fit.

---

### B. Database ORM

| Option | Lambda Performance | Type Safety | Monorepo Support |
| :--- | :--- | :--- | :--- |
| Prisma | Good (since v5) | Excellent | Can be problematic |
| Drizzle | Excellent | Excellent | Excellent |

**Prisma**: A popular, developer-friendly ORM. Historical performance issues in Lambda have reportedly been addressed since [Prisma 5](https://www.prisma.io/blog/prisma-5-f66prwkjx72s). However, it can introduce complexity in monorepo environments.

**Drizzle**: A database-first ORM designed for performance and a small footprint. Its SQL-like syntax offers fine-grained control and works seamlessly in monorepos.

> **Personal Note**: Over the last couple of years, Prisma has introduced more friction than benefits, especially in monorepo setups. For a new project, Drizzle migt be a preferred choice.

---

### C. Application Logic Pattern

**Effect-TS**: A functional programming library for TypeScript that provides powerful tools for managing side effects, dependency injection, and error handling. Its `Layer` system is a lightweight alternative to framework-level DI (like Nest.js modules) and is well-suited for Lambda's stateless execution model.

## 4. Open Architectural Questions

These decisions are critical for the SEC Integration Layer and need to be finalized.

### A. Repository & Code Organization

1.  **Isolated Microservices**: Each Lambda has its own folder/repo with NO shared business logic. Only stateless utilities/types are shared. (Maximum decoupling)
2.  **Shared Core Monorepo**: A central `packages/core` shares domain logic across Lambdas. (Maximum code reuse, risk of coupling)

**Code Structure**:
-   **Layer-Based (File Type)**: `src/controllers/`, `src/services/`. Good for small apps.
-   **Screaming Architecture (Feature-Based)**: `src/modules/filings/`, `src/modules/search/`. Recommended for complex domains like SEC data.

### B. Database Strategy

*Should services share a physical database or strictly own their data?*
-   **Option A: Shared Database**: All services connect to the same Postgres instance. Easy joins, simpler transactions, but tighter coupling.
-   **Option B: Database-per-Service**: Each service has its own logical/physical schema. Perfect isolation, but requires API composition for cross-domain queries (CQRS).

### C. Communication Patterns

*How do services talk to each other?*
-   **Option A: Synchronous HTTP**: One Lambda calls another via API Gateway. Simple, but introduces latency coupling and failure propagation.
-   **Option B: Event-Driven (Async)**: SQS, SNS, or EventBridge. Decoupled, resilient to spikes, supports eventual consistency.
-   **Option C: Redis Pub/Sub**: Extremely fast, but ephemeral (messages lost if no consumers).

### D. Lambda Visibility

-   **Option A: All Public**: Every Lambda is exposed via API Gateway.
-   **Option B: Mixed**: Public "API" Lambdas behind API Gateway + internal "Worker" Lambdas triggered only by events/queues.

### E. Workflow Orchestration: AWS Step Functions

*Should we use Step Functions to orchestrate complex multi-step processes?*

**Use Cases**:
-   Long-running workflows.
-   Multi-step processes with retry logic and error handling.
-   Coordination between multiple Lambdas without direct coupling.

**Pros**:
-   Visual workflow designer and built-in state management.
-   Native retry, error handling, and parallel execution.
-   Reduces custom orchestration code.

**Cons**:
-   Additional cost per state transition.
-   Adds complexity for simple workflows.
-   Vendor lock-in to AWS.

### F. Compute Strategy: Lambda Microservices vs. ECS Fargate Modular Monolith

*Is a microservices architecture on Lambda the right choice, or would a modular monolith on ECS Fargate be better?*

| Aspect | Lambda Microservices | ECS Fargate Modular Monolith |
| :--- | :--- | :--- |
| **Scaling** | Per-function, automatic | Per-container, manual/auto |
| **Cold Starts** | Yes (mitigated with provisioned) | No (always running) |
| **Cost Model** | Pay-per-invocation | Pay-per-hour (always-on) |
| **Deployment** | Independent per function | Single deployment unit |
| **Complexity** | High (many moving parts) | Lower (one codebase) |
| **Max Runtime** | 15 minutes | Unlimited |

**Lambda Microservices**:
-   *Pros*: Infinite scale, pay-per-use, forced decoupling, small blast radius.
-   *Cons*: Cold starts, complex inter-service communication, 15-min timeout, harder local development.

**ECS Fargate Modular Monolith**:
-   *Pros*: No cold starts, simpler deployment, in-process module calls, no runtime limits, easier debugging.
-   *Cons*: Requires capacity planning, always-on cost, risk of tight coupling if modules not well-defined.

> **Recommendation**: For high-throughput, bursty workloads with clear service boundaries, Lambda is ideal. For complex, long-running processes with predictable load, ECS Fargate with a modular monolith may offer simpler operations.

## 5. Proof of Concept (POC)

A separate "Notes Application" POC has been developed to validate the chosen technology stack (Effect, Drizzle, Hono/Effect Platform) and code organization patterns. **This POC is not representative of SEC domain logic**; it serves purely as a reference for:

-   **Effect-TS patterns**: Layers, Services, Repositories, Error handling.
-   **Code structure**: Domain, Application, Infrastructure, Interface layers.
-   **Lambda integration**: Using `@effect-aws/lambda` for serverless deployment.

### POC Code Examples

#### Domain Layer (Port Definition)
`packages/core/src/domain/user.ts`
```typescript
export class UserRepository extends Context.Tag("UserRepository")<
    UserRepository,
    {
        readonly create: (user: UserInsert) => Effect.Effect<User, UserAlreadyExists | DatabaseError>;
        readonly findByUsername: (username: string) => Effect.Effect<User | null, DatabaseError>;
    }
>() { }
```

#### Application Layer (Business Logic)
`packages/core/src/application/AuthService.ts`
```typescript
export const AuthServiceLive = Layer.effect(
    AuthService,
    Effect.gen(function* (_) {
        const userRepo = yield* _(UserRepository);
        return AuthService.of({
            signUp: (userData) => Effect.gen(function* (_) {
                const user = yield* _(userRepo.create(userData));
                return { token: generateToken(user), user };
            }),
        });
    })
);
```

#### Infrastructure Layer (Adapter Implementation)
`packages/core/src/infrastructure/repositories/UserRepository.ts`
```typescript
export const UserRepositoryLive = Layer.effect(
    UserRepository,
    Effect.gen(function* (_) {
        const db = yield* _(Database);
        return UserRepository.of({
            create: (user) => Effect.tryPromise({ try: () => db.insert(users).values(user).returning(), catch: (e) => new DatabaseError({ cause: e }) }),
        });
    })
);
```

#### Interface Layer (Lambda Entry Point)
`apps/auth/src/index.ts`
```typescript
const ApiLive = HttpApiBuilder.api(AuthApi).pipe(
    Layer.provide(AuthLive),
    Layer.provide(AuthServiceLive),
    Layer.provide(UserRepositoryLive),
    Layer.provide(DatabaseLive)
);
export const handler = LambdaHandler.fromHttpApi(ApiLive);
```
