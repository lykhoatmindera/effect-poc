import { Schema, Effect, Context } from "effect";
import { DatabaseError, UserAlreadyExists } from "./errors.js";

// --- Entities ---

export const User = Schema.Struct({
    id: Schema.Number,
    username: Schema.String,
    password: Schema.String,
    createdAt: Schema.DateFromSelf.annotations({ jsonSchema: { type: "string", format: "date-time" } }),
    updatedAt: Schema.DateFromSelf.annotations({ jsonSchema: { type: "string", format: "date-time" } }),
});

export type User = Schema.Schema.Type<typeof User>;

export const UserInsert = Schema.Struct({
    username: Schema.String,
    password: Schema.String,
});

export type UserInsert = Schema.Schema.Type<typeof UserInsert>;

// --- Repository Interface ---

export class UserRepository extends Context.Tag("@notes-app/UserRepository")<
    UserRepository,
    {
        readonly create: (
            user: UserInsert
        ) => Effect.Effect<User, UserAlreadyExists | DatabaseError>;
        readonly findByUsername: (
            username: string
        ) => Effect.Effect<User | null, DatabaseError>;
        readonly findById: (
            id: number
        ) => Effect.Effect<User | null, DatabaseError>;
    }
>() {}
