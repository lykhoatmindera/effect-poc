import { Schema, Effect, Context } from "effect";
import { DatabaseError, NoteNotFound } from "./errors.js";

// --- Entities ---

export const Note = Schema.Struct({
    id: Schema.Number,
    userId: Schema.Number,
    title: Schema.String,
    content: Schema.String,
    createdAt: Schema.DateFromSelf.annotations({ jsonSchema: { type: "string", format: "date-time" } }),
    updatedAt: Schema.DateFromSelf.annotations({ jsonSchema: { type: "string", format: "date-time" } }),
});

export type Note = Schema.Schema.Type<typeof Note>;

export const NoteInsert = Schema.Struct({
    userId: Schema.Number,
    title: Schema.String,
    content: Schema.String,
});

export type NoteInsert = Schema.Schema.Type<typeof NoteInsert>;

// --- Repository Interface ---

export class NoteRepository extends Context.Tag("@notes-app/NoteRepository")<
    NoteRepository,
    {
        readonly create: (note: NoteInsert) => Effect.Effect<Note, DatabaseError>;
        readonly update: (
            id: number,
            note: Partial<NoteInsert>,
            userId: number
        ) => Effect.Effect<Note, NoteNotFound | DatabaseError>;
        readonly delete: (
            id: number,
            userId: number
        ) => Effect.Effect<void, NoteNotFound | DatabaseError>;
        readonly findById: (
            id: number,
            userId: number
        ) => Effect.Effect<Note | null, DatabaseError>;
        readonly findAllByUserId: (
            userId: number
        ) => Effect.Effect<Note[], DatabaseError>;
    }
>() {}
