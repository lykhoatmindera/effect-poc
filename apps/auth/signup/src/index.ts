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

const SignupGroup = HttpApiGroup.make("signup").add(
    HttpApiEndpoint.post("signUp", "/signup")
        .setPayload(UserInsert)
        .addSuccess(AuthResponse)
        .addError(Schema.String)
);

export const SignupApi = HttpApi.make("signup_api")
    .add(SignupGroup)
    .annotate(OpenApi.Title, "Auth Signup API")
    .annotate(OpenApi.Version, "1.0.0");

// --- API Implementation ---

const SignupLive = HttpApiBuilder.group(SignupApi, "signup", (handlers) =>
    handlers.handle("signUp", ({ payload }) =>
        Effect.gen(function* () {
            const authService = yield* AuthService;
            return yield* authService.signUp(payload).pipe(
                Effect.catchAll((e) =>
                    Effect.fail(
                        e._tag === "UserAlreadyExists"
                            ? "User already exists"
                            : "Database error"
                    )
                )
            );
        })
    )
);

const ApiLive = HttpApiBuilder.api(SignupApi).pipe(
    Layer.provide(SignupLive),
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
        Layer.provide(
            HttpApiBuilder.middlewareOpenApi({ path: "/openapi.json" })
        ),
        Layer.provide(ServerLive),
        Layer.provide(ApiLive)
    );

    Effect.runFork(Layer.launch(HttpLive as any));
    console.log("Auth Signup Lambda running on http://localhost:3001");
    console.log("OpenAPI spec: http://localhost:3001/openapi.json");
}
