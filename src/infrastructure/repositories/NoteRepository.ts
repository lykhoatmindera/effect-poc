import { Effect, Layer } from "effect";
import { Database } from "../database/client";
import { notes } from "../database/schema";
import { NoteRepository } from "../../domain/note";
import { DatabaseError, NoteNotFound } from "../../domain/errors";
import { eq, and, desc } from "drizzle-orm";

export const NoteRepositoryLive = Layer.effect(
    NoteRepository,
    Effect.gen(function* (_) {
        const db = yield* _(Database);

        return NoteRepository.of({
            create: (note) =>
                Effect.tryPromise({
                    try: async () => {
                        const [newNote] = await db.insert(notes).values(note).returning();
                        return newNote;
                    },
                    catch: (error) => new DatabaseError({ cause: error })
                }),

            update: (id, noteData, userId) =>
                Effect.tryPromise({
                    try: async () => {
                        const [updatedNote] = await db
                            .update(notes)
                            .set({ ...noteData, updatedAt: new Date() })
                            .where(and(eq(notes.id, id), eq(notes.userId, userId)))
                            .returning();

                        if (!updatedNote) {
                            throw new NoteNotFound({ id });
                        }
                        return updatedNote;
                    },
                    catch: (error) => {
                        if (error instanceof NoteNotFound) return error;
                        return new DatabaseError({ cause: error });
                    }
                }),

            delete: (id, userId) =>
                Effect.tryPromise({
                    try: async () => {
                        const result = await db
                            .delete(notes)
                            .where(and(eq(notes.id, id), eq(notes.userId, userId)))
                            .returning();

                        if (result.length === 0) {
                            throw new NoteNotFound({ id });
                        }
                    },
                    catch: (error) => {
                        if (error instanceof NoteNotFound) return error;
                        return new DatabaseError({ cause: error });
                    }
                }),

            findById: (id, userId) =>
                Effect.tryPromise({
                    try: async () => {
                        const result = await db
                            .select()
                            .from(notes)
                            .where(and(eq(notes.id, id), eq(notes.userId, userId)));
                        return result[0] || null;
                    },
                    catch: (error) => new DatabaseError({ cause: error })
                }),

            findAllByUserId: (userId) =>
                Effect.tryPromise({
                    try: async () => {
                        return await db
                            .select()
                            .from(notes)
                            .where(eq(notes.userId, userId))
                            .orderBy(desc(notes.id)); // Assuming new notes first
                    },
                    catch: (error) => new DatabaseError({ cause: error })
                })
        });
    })
);
