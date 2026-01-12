# Decoupled Architecture Plan: Ports & Adapters

## Context
We need to support two deployment modes for our application:
1.  **Monolith (`apps/api`)**: All services run in the same process. Communication should be direct function calls for performance and simplicity.
2.  **Microservices (`apps/auth`, `apps/notes`)**: Services run in isolated Lambdas. Communication must be asynchronous (EventBridge/SQS) or over HTTP.

## Solution: Dependency Injection (Ports & Adapters)
We will use Effect's dependency injection to decouple the *intent* (create a welcome note) from the *implementation* (call function vs send event).

---

## 1. The Port (Interface)
**Location:** `packages/core/src/domain/ports/WelcomeNoteGenerator.ts`

This interface defines the capability `AuthService` relies on. It does not dictate *how* it is done.

```typescript
import { Effect, Context } from "effect";

export interface WelcomeNoteGenerator {
  readonly createWelcomeNote: (userId: number) => Effect.Effect<void>;
}

export const WelcomeNoteGenerator = Context.GenericTag<WelcomeNoteGenerator>(
  "@app/core/WelcomeNoteGenerator"
);
```

---

## 2. The Consumer (Domain Service)
**Location:** `packages/core/src/application/AuthService.ts`

`AuthService` requests the `WelcomeNoteGenerator` capability. It remains ignorant of the implementation details.

```typescript
import { Effect, Layer, Context } from "effect";
import { UserRepository } from "../domain/user";
import { WelcomeNoteGenerator } from "../domain/ports/WelcomeNoteGenerator";

export const AuthServiceLive = Layer.effect(
  AuthService,
  Effect.gen(function* (_) {
    const userRepo = yield* _(UserRepository);
    // 1. Inject the dependency
    const noteGen = yield* _(WelcomeNoteGenerator);

    return AuthService.of({
      signUp: (userData) =>
        Effect.gen(function* (_) {
          const user = yield* _(userRepo.create(userData));

          // 2. Use the Port: details are abstracted away
          yield* _(noteGen.createWelcomeNote(user.id));

          return { user };
        }),
      // ... other methods
    });
  })
);
```

---

## 3. Implementation A: Direct Adapter (Monolith)
**Location:** `packages/core/src/infrastructure/welcome-note/WelcomeNoteDirect.ts`
**Target:** `apps/api`

This implementation calls `NoteService` directly in memory. It is synchronous and transactional (if configured).

```typescript
import { Effect, Layer } from "effect";
import { WelcomeNoteGenerator } from "../../domain/ports/WelcomeNoteGenerator";
import { NoteService } from "../../application/NoteService";

export const WelcomeNoteDirectLive = Layer.effect(
  WelcomeNoteGenerator,
  Effect.gen(function* (_) {
    // Depends on the actual NoteService
    const noteService = yield* _(NoteService);

    return {
      createWelcomeNote: (userId) => 
        noteService.createNote({
          userId,
          title: "Welcome!",
          content: "Thanks for joining our monolith."
        })
    };
  })
);
```

---

## 4. Implementation B: Event Adapter (Microservice)
**Location:** `packages/core/src/infrastructure/welcome-note/WelcomeNoteEvent.ts`
**Target:** `apps/auth`

This implementation sends an event to EventBridge. It requires no knowledge of `NoteService` or its database.

```typescript
import { Effect, Layer } from "effect";
import { EventBridgeClient, PutEventsCommand } from "@aws-sdk/client-eventbridge";
import { WelcomeNoteGenerator } from "../../domain/ports/WelcomeNoteGenerator";

export const WelcomeNoteEventLive = Layer.effect(
    WelcomeNoteGenerator,
    Effect.gen(function*(_) {
        // Can optionally inject a configuration service here
        const client = new EventBridgeClient({});

        return {
            createWelcomeNote: (userId) => Effect.promise(() => 
                client.send(new PutEventsCommand({
                    Entries: [{
                        Source: "com.notesapp.auth",
                        DetailType: "UserCreated",
                        Detail: JSON.stringify({ userId }),
                        EventBusName: "notes-app-bus"
                    }]
                }))
            )
        };
    })
);
```

---

## 5. Wiring (Dependency Injection)

### Wiring the Monolith (`apps/api`)
```typescript
// apps/api/src/index.ts

const ApiLayer = AuthServiceLive.pipe(
  // Use DIRECT implementation
  Layer.provide(WelcomeNoteDirectLive), 
  // Must provide NoteService implementation
  Layer.provide(NoteServiceLive),       
  Layer.provide(RepositoriesLive)
);
```

### Wiring the Lambda (`apps/auth`)
```typescript
// apps/auth/src/index.ts

const AuthLambdaLayer = AuthServiceLive.pipe(
  // Use EVENT implementation
  Layer.provide(WelcomeNoteEventLive),
  // NoteService is NOT required, keeping cold start low
  Layer.provide(UserRepositoryLive)
);
```
