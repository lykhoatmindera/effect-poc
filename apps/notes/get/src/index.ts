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

// --- API Definition ---

const GetNoteGroup = HttpApiGroup.make("notes")
    .add(
        HttpApiEndpoint.get("getNote", "/:id")
            .setPath(Schema.Struct({ id: Schema.NumberFromString }))
            .addSuccess(Note)
            .addError(Schema.String)
            .middleware(Authentication)
    );

export const GetNoteApi = HttpApi.make("notes_get_api")
    .add(GetNoteGroup)
    .annotate(OpenApi.Title, "Notes Get API")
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

const NotesLive = HttpApiBuilder.group(GetNoteApi, "notes", (handlers) =>
    handlers.handle("getNote", ({ path }) =>
        Effect.gen(function* () {
            const user = yield* CurrentUser;
            const noteService = yield* NoteService;
            const note = yield* noteService.getNote(path.id, user.id).pipe(
                Effect.catchAll(() => Effect.fail("Failed to get note"))
            );
            if (!note) {
                return yield* Effect.fail("Note not found");
            }
            return note;
        })
    )
);

const ApiLive = HttpApiBuilder.api(GetNoteApi).pipe(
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
    const ServerLive = NodeHttpServer.layer(createServer, { port: 3005 });
    const HttpLive = HttpApiBuilder.serve().pipe(
        Layer.provide(
            HttpApiBuilder.middlewareOpenApi({ path: "/openapi.json" })
        ),
        Layer.provide(ServerLive),
        Layer.provide(ApiLive)
    );

    Effect.runFork(Layer.launch(HttpLive as any));
    console.log("Notes Get Lambda running on http://localhost:3005");
    console.log("OpenAPI spec: http://localhost:3005/openapi.json");
}
