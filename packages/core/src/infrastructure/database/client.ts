import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';
import { Context, Effect, Layer } from 'effect';

const { Pool } = pg; // Destructure to fix type issues sometimes or just for cleanliness

export class Database extends Context.Tag("Database")<
    Database,
    ReturnType<typeof drizzle<typeof schema>>
>() { }

export const DatabaseLive = Layer.effect(
    Database,
    Effect.sync(() => {
        const pool = new Pool({
            connectionString: process.env.DATABASE_URL || "postgres://user:password@localhost:5432/notes_app",
        });
        return drizzle(pool, { schema });
    })
);
