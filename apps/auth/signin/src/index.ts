import {
    HttpApi,
    HttpApiBuilder,
    HttpApiEndpoint,
    HttpApiGroup,
    OpenApi,
} from "@effect/platform";
import { NodeHttpServer } from "@effect/platform-node";
import { Effect, Layer, Schema } from "effect";
import { createServer } from "node:http";
import { LambdaHandler } from "@effect-aws/lambda";
import {
    AuthService,
    AuthServiceLive,
    UserInsert,
} from "@notes-app/application";
import {
    DatabaseLive,
    UserRepositoryLive,
} from "@notes-app/persistence";

// --- API Definition ---

const AuthResponse = Schema.Struct({
    token: Schema.String,
    user: Schema.Struct({
        id: Schema.Number,
        username: Schema.String,
        createdAt: Schema.Date,
        updatedAt: Schema.Date,
    }),
});

const SigninGroup = HttpApiGroup.make("signin").add(
    HttpApiEndpoint.post("signIn", "/signin")
        .setPayload(UserInsert)
        .addSuccess(AuthResponse)
        .addError(Schema.String)
);

export const SigninApi = HttpApi.make("signin_api")
    .add(SigninGroup)
    .annotate(OpenApi.Title, "Auth Signin API")
    .annotate(OpenApi.Version, "1.0.0");

// --- API Implementation ---

const SigninLive = HttpApiBuilder.group(SigninApi, "signin", (handlers) =>
    handlers.handle("signIn", ({ payload }) =>
        Effect.gen(function* () {
            const authService = yield* AuthService;
            return yield* authService.signIn(payload).pipe(
                Effect.catchAll((e) =>
                    Effect.fail(
                        e._tag === "InvalidCredentials"
                            ? "Invalid credentials"
                            : "Database error"
                    )
                )
            );
        })
    )
);

const ApiLive = HttpApiBuilder.api(SigninApi).pipe(
    Layer.provide(SigninLive),
    Layer.provide(AuthServiceLive),
    Layer.provide(UserRepositoryLive),
    Layer.provide(DatabaseLive)
);

// --- Entry Points ---

// AWS Lambda Handler
export const handler = LambdaHandler.fromHttpApi(ApiLive as any);

// Local Dev Server
if (process.env.NODE_ENV !== "production") {
    const ServerLive = NodeHttpServer.layer(createServer, { port: 3002 });
    const HttpLive = HttpApiBuilder.serve().pipe(
        Layer.provide(
            HttpApiBuilder.middlewareOpenApi({ path: "/openapi.json" })
        ),
        Layer.provide(ServerLive),
        Layer.provide(ApiLive)
    );

    Effect.runFork(Layer.launch(HttpLive as any));
    console.log("Auth Signin Lambda running on http://localhost:3002");
    console.log("OpenAPI spec: http://localhost:3002/openapi.json");
}
