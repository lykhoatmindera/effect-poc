import { Effect, Layer, Context } from "effect";
import { NoteRepository, NoteInsert } from "../domain/note";
import * as Errors from "../domain/errors";

export class NoteService extends Context.Tag("NoteService")<
    NoteService,
    {
        readonly createNote: (note: NoteInsert) => Effect.Effect<any, Errors.DatabaseError>;
        readonly getNotes: (userId: number) => Effect.Effect<any[], Errors.DatabaseError>;
        readonly getNote: (id: number, userId: number) => Effect.Effect<any, Errors.DatabaseError | Errors.NoteNotFound>;
        readonly updateNote: (id: number, note: Partial<NoteInsert>, userId: number) => Effect.Effect<any, Errors.DatabaseError | Errors.NoteNotFound>;
        readonly deleteNote: (id: number, userId: number) => Effect.Effect<void, Errors.DatabaseError | Errors.NoteNotFound>;
    }
>() { }

export const NoteServiceLive = Layer.effect(
    NoteService,
    Effect.gen(function* (_) {
        const repo = yield* _(NoteRepository);
        return NoteService.of({
            createNote: repo.create,
            getNotes: repo.findAllByUserId,
            getNote: repo.findById,
            updateNote: repo.update,
            deleteNote: repo.delete
        });
    })
);
