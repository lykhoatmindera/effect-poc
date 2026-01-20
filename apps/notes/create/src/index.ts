import {
    HttpApi,
    HttpApiBuilder,
    HttpApiEndpoint,
    HttpApiGroup,
    HttpApiMiddleware,
    HttpApiSecurity,
    OpenApi,
} from "@effect/platform";
import { NodeHttpServer } from "@effect/platform-node";
import { Effect, Layer, Context, Redacted, Schema } from "effect";
import { createServer } from "node:http";
import { LambdaHandler } from "@effect-aws/lambda";
import jwt from "jsonwebtoken";
import {
    NoteService,
    NoteServiceLive,
    Note,
} from "@notes-app/application";
import {
    DatabaseLive,
    NoteRepositoryLive,
} from "@notes-app/persistence";

// --- Middleware: Authentication ---

class CurrentUser extends Context.Tag("CurrentUser")<
    CurrentUser,
    { id: number; username: string }
>() { }

class Authentication extends HttpApiMiddleware.Tag<Authentication>()(
    "Authentication",
    {
        failure: Schema.Struct({
            status: Schema.Literal(401),
            message: Schema.String,
        }),
        provides: CurrentUser,
        security: {
            bearer: HttpApiSecurity.bearer,
        },
    }
) { }

// --- Request Schema ---

const CreateNoteRequest = Schema.Struct({
    title: Schema.String,
    content: Schema.String,
});

// --- API Definition ---

const CreateNoteGroup = HttpApiGroup.make("notes")
    .add(
        HttpApiEndpoint.post("createNote", "/")
            .setPayload(CreateNoteRequest)
            .addSuccess(Note)
            .addError(Schema.String)
            .middleware(Authentication)
    );

export const CreateNoteApi = HttpApi.make("notes_create_api")
    .add(CreateNoteGroup)
    .annotate(OpenApi.Title, "Notes Create API")
    .annotate(OpenApi.Version, "1.0.0");

// --- API Implementation ---

const AuthenticationLive = Layer.succeed(Authentication, {
    bearer: (token) =>
        Effect.gen(function* () {
            const tokenString = Redacted.value(token);
            try {
                const decoded = jwt.verify(
                    tokenString,
                    process.env.JWT_SECRET || "secret"
                ) as { id: number; username: string };
                return decoded;
            } catch {
                return yield* Effect.fail({
                    status: 401 as const,
                    message: "Invalid token",
                });
            }
        }),
});

const NotesLive = HttpApiBuilder.group(CreateNoteApi, "notes", (handlers) =>
    handlers.handle("createNote", ({ payload }) =>
        Effect.gen(function* () {
            const user = yield* CurrentUser;
            const noteService = yield* NoteService;
            return yield* noteService.createNote({
                userId: user.id,
                title: payload.title,
                content: payload.content,
            }).pipe(
                Effect.catchAll(() => Effect.fail("Failed to create note"))
            );
        })
    )
);

const ApiLive = HttpApiBuilder.api(CreateNoteApi).pipe(
    Layer.provide(NotesLive),
    Layer.provide(AuthenticationLive),
    Layer.provide(NoteServiceLive),
    Layer.provide(NoteRepositoryLive),
    Layer.provide(DatabaseLive)
);

// --- Entry Points ---

// AWS Lambda Handler
export const handler = LambdaHandler.fromHttpApi(ApiLive as any);

// Local Dev Server
if (process.env.NODE_ENV !== "production") {
    const ServerLive = NodeHttpServer.layer(createServer, { port: 3004 });
    const HttpLive = HttpApiBuilder.serve().pipe(
        Layer.provide(
            HttpApiBuilder.middlewareOpenApi({ path: "/openapi.json" })
        ),
        Layer.provide(ServerLive),
        Layer.provide(ApiLive)
    );

    Effect.runFork(Layer.launch(HttpLive as any));
    console.log("Notes Create Lambda running on http://localhost:3004");
    console.log("OpenAPI spec: http://localhost:3004/openapi.json");
}
