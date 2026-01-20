import { Effect, Layer } from "effect";
import { eq } from "drizzle-orm";
import { Database } from "../client.js";
import { users } from "../schema.js";
import {
    UserRepository,
    DatabaseError,
    UserAlreadyExists,
} from "@notes-app/application";

export const UserRepositoryLive = Layer.effect(
    UserRepository,
    Effect.gen(function* () {
        const db = yield* Database;

        return {
            create: (user) =>
                Effect.tryPromise({
                    try: async () => {
                        const [newUser] = await db
                            .insert(users)
                            .values(user)
                            .returning();
                        return newUser;
                    },
                    catch: (error: unknown) => {
                        if (
                            typeof error === "object" &&
                            error !== null &&
                            "code" in error &&
                            error.code === "23505"
                        ) {
                            return new UserAlreadyExists({ username: user.username });
                        }
                        return new DatabaseError({ cause: error });
                    },
                }),

            findByUsername: (username) =>
                Effect.tryPromise({
                    try: async () => {
                        const result = await db
                            .select()
                            .from(users)
                            .where(eq(users.username, username));
                        return result[0] || null;
                    },
                    catch: (error) => new DatabaseError({ cause: error }),
                }),

            findById: (id) =>
                Effect.tryPromise({
                    try: async () => {
                        const result = await db
                            .select()
                            .from(users)
                            .where(eq(users.id, id));
                        return result[0] || null;
                    },
                    catch: (error) => new DatabaseError({ cause: error }),
                }),
        };
    })
);
