import { defineConfig } from "drizzle-kit";

export default defineConfig({
    schema: "./src/infrastructure/database/schema.ts",
    out: "./drizzle",
    dialect: "postgresql",
    dbCredentials: {
        url: process.env.DATABASE_URL || "postgres://user:password@localhost:5432/notes_app",
    },
});
