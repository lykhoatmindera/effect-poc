import { HttpApi, HttpApiBuilder, HttpApiEndpoint, HttpApiGroup, OpenApi } from "@effect/platform";
import { NodeHttpServer } from "@effect/platform-node";
import { Effect, Layer } from "effect";
import { createServer } from "node:http";
import { LambdaHandler } from "@effect-aws/lambda";
import {
    DatabaseLive,
    UserRepositoryLive,
    AuthServiceLive,
    AuthService,
    UserInsert,
    User
} from "@notes-app/core";
import { Schema } from "effect";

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

const ApiLive = HttpApiBuilder.api(AuthApi).pipe(
    Layer.provide(AuthLive),
    Layer.provide(AuthServiceLive),
    Layer.provide(UserRepositoryLive),
    Layer.provide(DatabaseLive)
);

// --- Entry Points ---

// AWS Lambda Handler
export const handler = LambdaHandler.fromHttpApi(ApiLive as any);

// Local Dev Server
if (process.env.NODE_ENV !== "production") {
    const ServerLive = NodeHttpServer.layer(createServer, { port: 3001 });
    const HttpLive = HttpApiBuilder.serve().pipe(
        Layer.provide(HttpApiBuilder.middlewareOpenApi({ path: "/openapi.json" })),
        Layer.provide(ServerLive),
        Layer.provide(ApiLive)
    );

    Effect.runFork(Layer.launch(HttpLive));
    console.log("Auth Lambda running on http://localhost:3001");
    console.log("OpenAPI spec: http://localhost:3001/openapi.json");
}
