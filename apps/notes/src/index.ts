import { Hono } from "hono";
import { Effect, Layer, ManagedRuntime, Runtime } from "effect";
import { serve } from "@hono/node-server";
import { handle } from "hono/aws-lambda";
import { Schema, JSONSchema } from "@effect/schema";
import { verify } from "hono/jwt";
import { createMiddleware } from "hono/factory";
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

// Layer with Auth (for JWT verification) and Notes
const NotesLayer = Layer.mergeAll(
    AuthServiceLive,
    NoteServiceLive
).pipe(
    Layer.provide(Layer.mergeAll(UserRepositoryLive, NoteRepositoryLive)),
    Layer.provide(DatabaseLive)
);

const runtime = ManagedRuntime.make(NotesLayer);
const app = new Hono<{ Variables: { user: { id: number; username: string } } }>();

// Initialize Runtime
const rt = await runtime.runtime();

// OpenAPI Spec endpoint
app.get("/openapi.json", (c) => {
    return c.json({
        openapi: "3.1.0",
        info: {
            title: "Notes Service API",
            version: "1.0.0",
            description: "Notes microservice for Notes App"
        },
        components: {
            securitySchemes: {
                BearerAuth: {
                    type: "http",
                    scheme: "bearer",
                    bearerFormat: "JWT"
                }
            }
        },
        security: [{ BearerAuth: [] }],
        paths: {
            "/": {
                get: {
                    summary: "List all notes for authenticated user",
                    tags: ["Notes"],
                    responses: {
                        "200": { description: "List of notes" },
                        "401": { description: "Unauthorized" }
                    }
                },
                post: {
                    summary: "Create a new note",
                    tags: ["Notes"],
                    requestBody: {
                        required: true,
                        content: {
                            "application/json": {
                                schema: JSONSchema.make(NoteInsert)
                            }
                        }
                    },
                    responses: {
                        "201": { description: "Note created" },
                        "400": { description: "Validation failed" },
                        "401": { description: "Unauthorized" }
                    }
                }
            },
            "/{id}": {
                get: {
                    summary: "Get a note by ID",
                    tags: ["Notes"],
                    parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }],
                    responses: {
                        "200": { description: "Note found" },
                        "404": { description: "Note not found" },
                        "401": { description: "Unauthorized" }
                    }
                },
                put: {
                    summary: "Update a note",
                    tags: ["Notes"],
                    parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }],
                    responses: {
                        "200": { description: "Note updated" },
                        "404": { description: "Note not found" },
                        "401": { description: "Unauthorized" }
                    }
                },
                delete: {
                    summary: "Delete a note",
                    tags: ["Notes"],
                    parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }],
                    responses: {
                        "200": { description: "Note deleted" },
                        "404": { description: "Note not found" },
                        "401": { description: "Unauthorized" }
                    }
                }
            }
        }
    });
});

// Auth Middleware
const authMiddleware = createMiddleware(async (c, next) => {
    const token = c.req.header('Authorization')?.split(' ')[1];
    if (!token) return c.json({ error: 'Unauthorized' }, 401);
    try {
        const payload = await verify(token, process.env.JWT_SECRET || 'secret');
        c.set('user', payload as any);
        await next();
    } catch {
        return c.json({ error: 'Unauthorized' }, 401);
    }
});

app.use("/*", authMiddleware);

// Create Note
app.post("/", async (c) => {
    const user = c.get('user');
    const body = await c.req.json();

    const program = Effect.gen(function* (_) {
        const noteService = yield* _(NoteService);
        return yield* _(noteService.createNote({ ...body, userId: user.id }));
    });

    const exit = await Runtime.runPromiseExit(rt)(program);

    if (exit._tag === "Failure") {
        return c.json({ error: "Failed to create note" }, 500);
    }

    return c.json(exit.value, 201);
});

// List Notes
app.get("/", async (c) => {
    const user = c.get('user');

    const program = Effect.gen(function* (_) {
        const noteService = yield* _(NoteService);
        return yield* _(noteService.getNotes(user.id));
    });

    const exit = await Runtime.runPromiseExit(rt)(program);

    if (exit._tag === "Failure") {
        return c.json({ error: "Failed to fetch notes" }, 500);
    }

    return c.json(exit.value);
});

// Get Note by ID
app.get("/:id", async (c) => {
    const user = c.get('user');
    const id = Number(c.req.param('id'));

    const program = Effect.gen(function* (_) {
        const noteService = yield* _(NoteService);
        return yield* _(noteService.getNote(id, user.id));
    });

    const exit = await Runtime.runPromiseExit(rt)(program);

    if (exit._tag === "Failure" || !exit.value) {
        return c.json({ error: "Note not found" }, 404);
    }

    return c.json(exit.value);
});

// Update Note
app.put("/:id", async (c) => {
    const user = c.get('user');
    const id = Number(c.req.param('id'));
    const body = await c.req.json();

    const program = Effect.gen(function* (_) {
        const noteService = yield* _(NoteService);
        return yield* _(noteService.updateNote(id, body, user.id));
    });

    const exit = await Runtime.runPromiseExit(rt)(program);

    if (exit._tag === "Failure") {
        return c.json({ error: "Failed to update note" }, 500);
    }

    return c.json(exit.value);
});

// Delete Note
app.delete("/:id", async (c) => {
    const user = c.get('user');
    const id = Number(c.req.param('id'));

    const program = Effect.gen(function* (_) {
        const noteService = yield* _(NoteService);
        yield* _(noteService.deleteNote(id, user.id));
        return { success: true };
    });

    const exit = await Runtime.runPromiseExit(rt)(program);

    if (exit._tag === "Failure") {
        return c.json({ error: "Failed to delete note" }, 500);
    }

    return c.json(exit.value);
});

// Export for AWS Lambda
export const handler = handle(app);

// Local dev server
if (process.env.NODE_ENV !== "production") {
    serve({
        fetch: app.fetch,
        port: 3002
    });
    console.log("Notes Lambda running on http://localhost:3002");
    console.log("OpenAPI spec: http://localhost:3002/openapi.json");
}
