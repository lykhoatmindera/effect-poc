import { Effect, Layer, Context } from "effect";
import { NoteRepository, NoteInsert, Note } from "../domain/note.js";
import { DatabaseError, NoteNotFound } from "../domain/errors.js";

// --- Service Interface ---

export class NoteService extends Context.Tag("@notes-app/NoteService")<
    NoteService,
    {
        readonly createNote: (note: NoteInsert) => Effect.Effect<Note, DatabaseError>;
        readonly getNotes: (userId: number) => Effect.Effect<Note[], DatabaseError>;
        readonly getNote: (id: number, userId: number) => Effect.Effect<Note | null, DatabaseError>;
        readonly updateNote: (id: number, note: Partial<NoteInsert>, userId: number) => Effect.Effect<Note, DatabaseError | NoteNotFound>;
        readonly deleteNote: (id: number, userId: number) => Effect.Effect<void, DatabaseError | NoteNotFound>;
    }
>() {}

// --- Service Implementation ---

export const NoteServiceLive = Layer.effect(
    NoteService,
    Effect.gen(function* () {
        const repo = yield* NoteRepository;

        return {
            createNote: repo.create,
            getNotes: repo.findAllByUserId,
            getNote: repo.findById,
            updateNote: repo.update,
            deleteNote: repo.delete,
        };
    })
);
