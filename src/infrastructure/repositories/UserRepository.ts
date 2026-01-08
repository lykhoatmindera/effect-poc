import { Effect, Layer } from "effect";
import { Database } from "../database/client";
import { users } from "../database/schema";
import { UserRepository } from "../../domain/user";
import { DatabaseError, UserAlreadyExists } from "../../domain/errors";
import { eq } from "drizzle-orm";

export const UserRepositoryLive = Layer.effect(
    UserRepository,
    Effect.gen(function* (_) {
        const db = yield* _(Database);

        return UserRepository.of({
            create: (user) =>
                Effect.tryPromise({
                    try: async () => {
                        const [newUser] = await db.insert(users).values(user).returning();
                        return newUser;
                    },
                    catch: (error: any) => {
                        if (error.code === '23505') { // Postgres unique violation
                            return new UserAlreadyExists({ username: user.username });
                        }
                        return new DatabaseError({ cause: error });
                    }
                }),

            findByUsername: (username) =>
                Effect.tryPromise({
                    try: async () => {
                        const result = await db.select().from(users).where(eq(users.username, username));
                        return result[0] || null;
                    },
                    catch: (error) => new DatabaseError({ cause: error })
                }),

            findById: (id) =>
                Effect.tryPromise({
                    try: async () => {
                        const result = await db.select().from(users).where(eq(users.id, id));
                        return result[0] || null;
                    },
                    catch: (error) => new DatabaseError({ cause: error })
                })
        });
    })
);
