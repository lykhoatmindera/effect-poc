import { Hono } from "hono";
import { Runtime, Effect } from "effect";
import { NoteService } from "../../../application/NoteService";
import { Note, NoteInsert } from "../../../domain/note";
import { defineRoute } from "../openapi";
import { Schema } from "@effect/schema";

type Env = {
    Variables: {
        user: { id: number; username: string };
    };
};

export const createNoteRoutes = (runtime: Runtime.Runtime<NoteService>) => {
    const app = new Hono<Env>();

    const NoteBody = Schema.Struct({
        title: Schema.String,
        content: Schema.String
    });

    // Create Note
    defineRoute(app, runtime, {
        method: "post",
        path: "/",
        prefix: "/notes",
        summary: "Create a note",
        tags: ["Notes"],
        security: [{ BearerAuth: [] }],
        request: {
            body: NoteBody
        },
        response: {
            201: Note
        },
        handler: (c, input: any) => Effect.gen(function* (_) {
            const user = c.get('user');
            if (!user) return Effect.fail(new Error("Unauthorized"));

            const noteService = yield* _(NoteService);
            const newNote = { ...input, userId: user.id };
            const result = yield* _(noteService.createNote(newNote));
            c.status(201);
            return result;
        }).pipe(
            Effect.catchTags({
                "DatabaseError": (e) => Effect.succeed(c.json({ error: "Internal Server Error" }, 500)) as any,
                "UnknownException": (e) => Effect.succeed(c.json({ error: "Internal Server Error" }, 500)) as any
            }) as any
        )
    });

    // List Notes
    defineRoute(app, runtime, {
        method: "get",
        path: "/",
        prefix: "/notes",
        summary: "List all notes",
        tags: ["Notes"],
        security: [{ BearerAuth: [] }],
        response: {
            200: Schema.Array(Note)
        },
        handler: (c, _) => Effect.gen(function* (_) {
            const user = c.get('user');
            const noteService = yield* _(NoteService);
            return yield* _(noteService.getNotes(user.id));
        }).pipe(
            Effect.catchAll((e) => Effect.succeed(c.json({ error: "Internal Server Error" }, 500)) as any)
        )
    });

    // Get Note
    defineRoute(app, runtime, {
        method: "get",
        path: "/:id",
        prefix: "/notes",
        summary: "Get a note by ID",
        tags: ["Notes"],
        security: [{ BearerAuth: [] }],
        response: {
            200: Note,
            404: Schema.Struct({ error: Schema.String })
        },
        handler: (c, _) => Effect.gen(function* (_) {
            const user = c.get('user');
            const id = Number(c.req.param('id'));
            const noteService = yield* _(NoteService);
            const note = yield* _(noteService.getNote(id, user.id));
            if (!note) {
                c.status(404);
                return { error: "Note not found" };
            }
            return note;
        }).pipe(
            Effect.catchAll((e) => Effect.succeed(c.json({ error: "Internal Server Error" }, 500)) as any)
        )
    });

    // Update Note
    defineRoute(app, runtime, {
        method: "put",
        path: "/:id",
        prefix: "/notes",
        summary: "Update a note",
        tags: ["Notes"],
        security: [{ BearerAuth: [] }],
        request: {
            body: NoteBody
        },
        response: {
            200: Note,
            404: Schema.Struct({ error: Schema.String })
        },
        handler: (c, input: any) => Effect.gen(function* (_) {
            const user = c.get('user');
            const id = Number(c.req.param('id'));
            const noteService = yield* _(NoteService);
            const result = yield* _(noteService.updateNote(id, input, user.id));
            return result;
        }).pipe(
            Effect.catchTags({
                "NoteNotFound": (e) => Effect.succeed(c.json({ error: "Note not found" }, 404)),
                "DatabaseError": (e) => Effect.succeed(c.json({ error: "Internal Server Error" }, 500))
            }) as any
        )
    });

    // Delete Note
    defineRoute(app, runtime, {
        method: "delete",
        path: "/:id",
        prefix: "/notes",
        summary: "Delete a note",
        tags: ["Notes"],
        security: [{ BearerAuth: [] }],
        response: {
            200: Schema.Struct({ success: Schema.Boolean }),
            404: Schema.Struct({ error: Schema.String })
        },
        handler: (c, _) => Effect.gen(function* (_) {
            const user = c.get('user');
            const id = Number(c.req.param('id'));
            const noteService = yield* _(NoteService);
            yield* _(noteService.deleteNote(id, user.id));
            return { success: true };
        }).pipe(
            Effect.catchTags({
                "NoteNotFound": (e) => Effect.succeed(c.json({ error: "Note not found" }, 404)),
                "DatabaseError": (e) => Effect.succeed(c.json({ error: "Internal Server Error" }, 500))
            }) as any
        )
    });

    return app;
};
