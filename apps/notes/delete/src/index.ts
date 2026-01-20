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

// --- API Definition ---

const DeleteNoteGroup = HttpApiGroup.make("notes")
    .add(
        HttpApiEndpoint.del("deleteNote", "/:id")
            .setPath(Schema.Struct({ id: Schema.NumberFromString }))
            .addSuccess(Schema.Struct({ success: Schema.Boolean }))
            .addError(Schema.String)
            .middleware(Authentication)
    );

export const DeleteNoteApi = HttpApi.make("notes_delete_api")
    .add(DeleteNoteGroup)
    .annotate(OpenApi.Title, "Notes Delete API")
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

const NotesLive = HttpApiBuilder.group(DeleteNoteApi, "notes", (handlers) =>
    handlers.handle("deleteNote", ({ path }) =>
        Effect.gen(function* () {
            const user = yield* CurrentUser;
            return yield* NoteService.deleteNote(user.id, path.id).pipe(
                Effect.map(() => ({ success: true })),
                Effect.catchAll(() => Effect.fail("Failed to delete note"))
            );
        })
    )
);

const ApiLive = HttpApiBuilder.api(DeleteNoteApi).pipe(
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
    const ServerLive = NodeHttpServer.layer(createServer, { port: 3007 });
    const HttpLive = HttpApiBuilder.serve().pipe(
        Layer.provide(
            HttpApiBuilder.middlewareOpenApi({ path: "/openapi.json" })
        ),
        Layer.provide(ServerLive),
        Layer.provide(ApiLive)
    );

    Effect.runFork(Layer.launch(HttpLive as any));
    console.log("Notes Delete Lambda running on http://localhost:3007");
    console.log("OpenAPI spec: http://localhost:3007/openapi.json");
}
