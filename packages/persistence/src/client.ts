import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";
import { Context, Effect, Layer } from "effect";

const { Pool } = pg;

export class Database extends Context.Tag("@notes-app/Database")<
    Database,
    ReturnType<typeof drizzle<typeof schema>>
>() {}

export const DatabaseLive = Layer.effect(
    Database,
    Effect.sync(() => {
        const pool = new Pool({
            connectionString:
                process.env.DATABASE_URL ||
                "postgres://user:password@localhost:5432/notes_app",
        });
        return drizzle(pool, { schema });
    })
);
