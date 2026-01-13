import { HttpApi, HttpApiBuilder, HttpApiEndpoint, HttpApiGroup, HttpApiMiddleware, OpenApi, HttpApiSchema, HttpApiSecurity } from "@effect/platform";
import { NodeHttpServer } from "@effect/platform-node";
import { Effect, Layer, Context, Redacted } from "effect";
import { createServer } from "node:http";
import { LambdaHandler } from "@effect-aws/lambda";
import { Schema } from "effect";
import jwt from "jsonwebtoken";
import {
    DatabaseLive,
    UserRepositoryLive,
    NoteRepositoryLive,
    AuthServiceLive,
    NoteServiceLive,
    NoteService,
    NoteInsert,
    Note
} from "@notes-app/core";

// --- Middleware: Authentication ---

class CurrentUser extends Context.Tag("CurrentUser")<CurrentUser, { id: number; username: string }>() { }

class Authentication extends HttpApiMiddleware.Tag<Authentication>()("Authentication", {
    failure: Schema.Struct({
        status: Schema.Literal(401),
        message: Schema.String
    }),
    provides: CurrentUser,
    security: {
        bearer: HttpApiSecurity.bearer
    }
}) { }

// --- API Definition ---

const NoteCreate = Schema.Struct({
    title: Schema.String,
    content: Schema.String,
});

const NotesGroup = HttpApiGroup.make("notes")
    .add(
        HttpApiEndpoint.get("listNotes", "/")
            .addSuccess(Schema.Array(Note))
            .addError(Schema.String)
            .middleware(Authentication)
    )
    .add(
        HttpApiEndpoint.post("createNote", "/")
            .setPayload(NoteCreate)
            .addSuccess(Note)
            .addError(Schema.String)
            .middleware(Authentication)
    )
    .add(
        HttpApiEndpoint.get("getNote", "/:id")
            .setPath(Schema.Struct({ id: Schema.NumberFromString }))
            .addSuccess(Note)
            .addError(Schema.String)
            .middleware(Authentication)
    )
    .add(
        HttpApiEndpoint.put("updateNote", "/:id")
            .setPath(Schema.Struct({ id: Schema.NumberFromString }))
            .setPayload(Schema.partial(NoteCreate))
            .addSuccess(Note)
            .addError(Schema.String)
            .middleware(Authentication)
    )
    .add(
        HttpApiEndpoint.del("deleteNote", "/:id")
            .setPath(Schema.Struct({ id: Schema.NumberFromString }))
            .addSuccess(Schema.Struct({ success: Schema.Boolean }))
            .addError(Schema.String)
            .middleware(Authentication)
    );

export const NotesApi = HttpApi.make("notes_api")
    .add(NotesGroup)
    .annotate(OpenApi.Title, "Notes Service API")
    .annotate(OpenApi.Version, "1.0.0");

// --- API Implementation ---

const AuthenticationLive = Layer.succeed(Authentication, {
    bearer: (token) => Effect.gen(function* (_) {
        const tokenString = Redacted.value(token);
        try {
            const decoded = jwt.verify(tokenString, process.env.JWT_SECRET || "secret") as unknown as { id: number; username: string };
            return decoded;
        } catch (err) {
            return yield* _(Effect.fail({ status: 401 as const, message: "Invalid token" }));
        }
    })
});

const NotesLive = HttpApiBuilder.group(NotesApi, "notes", (handlers) =>
    handlers
        .handle("listNotes", () =>
            Effect.gen(function* (_) {
                const user = yield* _(CurrentUser);
                const noteService = yield* _(NoteService);
                return yield* _(noteService.getNotes(user.id).pipe(
                    Effect.catchAll(() => Effect.fail("Failed to list notes"))
                ));
            })
        )
        .handle("createNote", ({ payload }) =>
            Effect.gen(function* (_) {
                const user = yield* _(CurrentUser);
                const noteService = yield* _(NoteService);
                return yield* _(noteService.createNote({ ...payload, userId: user.id }).pipe(
                    Effect.catchAll(() => Effect.fail("Failed to create note"))
                ));
            })
        )
        .handle("getNote", ({ path }) =>
            Effect.gen(function* (_) {
                const user = yield* _(CurrentUser);
                const noteService = yield* _(NoteService);
                // getNote returns Note | null (or undefined) or Effect?
                // Assuming it returns Effect
                return yield* _(noteService.getNote(path.id, user.id).pipe(
                    Effect.catchAll(() => Effect.fail("Failed to get note")),
                    Effect.flatMap(note => note ? Effect.succeed(note) : Effect.fail("Note not found"))
                ));
            })
        )
        .handle("updateNote", ({ path, payload }) =>
            Effect.gen(function* (_) {
                const user = yield* _(CurrentUser);
                const noteService = yield* _(NoteService);
                return yield* _(noteService.updateNote(path.id, payload, user.id).pipe(
                    Effect.catchAll(() => Effect.fail("Failed to update note"))
                ));
            })
        )
        .handle("deleteNote", ({ path }) =>
            Effect.gen(function* (_) {
                const user = yield* _(CurrentUser);
                const noteService = yield* _(NoteService);
                yield* _(noteService.deleteNote(path.id, user.id).pipe(
                    Effect.catchAll(() => Effect.fail("Failed to delete note"))
                ));
                return { success: true };
            })
        )
);

const ApiLive = HttpApiBuilder.api(NotesApi).pipe(
    Layer.provide(NotesLive),
    Layer.provide(AuthenticationLive),
    Layer.provide(NoteServiceLive),
    Layer.provide(AuthServiceLive),
    Layer.provide(Layer.mergeAll(UserRepositoryLive, NoteRepositoryLive)),
    Layer.provide(DatabaseLive)
);

// --- Entry Points ---

// AWS Lambda Handler
export const handler = LambdaHandler.fromHttpApi(ApiLive as any);

// Local Dev Server
if (process.env.NODE_ENV !== "production") {
    const ServerLive = NodeHttpServer.layer(createServer, { port: 3002 });
    const HttpLive = HttpApiBuilder.serve().pipe(
        Layer.provide(HttpApiBuilder.middlewareOpenApi({ path: "/openapi.json" })),
        Layer.provide(ServerLive),
        Layer.provide(ApiLive)
    );

    Effect.runFork(Layer.launch(HttpLive));
    console.log("Notes Lambda running on http://localhost:3002");
    console.log("OpenAPI spec: http://localhost:3002/openapi.json");
}
