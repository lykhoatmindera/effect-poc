import { Hono } from "hono";
import { Effect, Layer, ManagedRuntime, Runtime } from "effect";
import { DatabaseLive } from "./infrastructure/database/client";
import { UserRepositoryLive } from "./infrastructure/repositories/UserRepository";
import { NoteRepositoryLive } from "./infrastructure/repositories/NoteRepository";
import { RSSRepositoryLive } from "./infrastructure/repositories/RSSRepository";
import { RSSParserLive } from "./infrastructure/rss/RSSParser";
import { AuthServiceLive } from "./application/AuthService";
import { NoteServiceLive } from "./application/NoteService";
import { RSSServiceLive, RSSService } from "./application/RSSService";
import { createAuthRoutes } from "./interface/http/routes/auth";
import { createNoteRoutes } from "./interface/http/routes/notes";
import { createRSSRoutes } from "./interface/http/routes/rss";
import { authMiddleware } from "./interface/http/server";
import { OpenAPIRegistry } from "./infrastructure/openapi/registry";
import { html } from "hono/html";

// Construct the dependency graph (Main Layer)
// Infrastructure Layer - no external dependencies
const InfrastructureLayer = Layer.mergeAll(
    DatabaseLive,
    RSSParserLive
);

// Repository Layer - depends on Infrastructure
const RepositoryLayer = Layer.mergeAll(
    UserRepositoryLive,
    NoteRepositoryLive,
    RSSRepositoryLive
).pipe(Layer.provide(InfrastructureLayer));

// Application Layer - depends on Repositories
// Note: RSSServiceLive also needs RSSParser, so we need to provide both
const ApplicationLayer = Layer.mergeAll(
    AuthServiceLive,
    NoteServiceLive,
    RSSServiceLive
).pipe(
    Layer.provide(RepositoryLayer),
    Layer.provide(RSSParserLive) // RSSService needs RSSParser directly
);

// "The Main Layer" - fully composed
const MainLayer = ApplicationLayer;

// Create a ManagedRuntime to keep the services alive and get the Runtime
const runtime = ManagedRuntime.make(MainLayer);

// app setup
export const app = new Hono();

// Initialize Runtime (Top Level Await)
const rt = await runtime.runtime();

const authRoutes = createAuthRoutes(rt);
const noteRoutes = createNoteRoutes(rt);
const rssRoutes = createRSSRoutes(rt);

app.route('/auth', authRoutes);

// Protected routes
app.use('/notes/*', authMiddleware);
app.route('/notes', noteRoutes);

app.route('/rss', rssRoutes);

// OpenAPI Docs
app.get('/doc', (c) => {
    return c.json(OpenAPIRegistry.getInstance().generateOpenAPI());
});

app.get('/ui', (c) => {
    return c.html(`
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>SwaggerUI</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.11.0/swagger-ui.css" />
</head>
<body>
<div id="swagger-ui"></div>
<script src="https://unpkg.com/swagger-ui-dist@5.11.0/swagger-ui-bundle.js" crossorigin></script>
<script>
    window.onload = () => {
    window.ui = SwaggerUIBundle({
        url: '/doc',
        dom_id: '#swagger-ui',
    });
    };
</script>
</body>
</html>
    `);
});

// Cron for RSS Sync (every hour)
if (process.env.NODE_ENV !== 'test') {
    setInterval(() => {
        console.log("Running RSS Sync...");
        const syncProgram = Effect.gen(function* (_) {
            const rss = yield* _(RSSService);
            yield* _(rss.syncFeeds());
        });
        Runtime.runPromise(rt)(syncProgram).catch(console.error);
    }, 1000 * 60 * 60);
}

// Start HTTP server with Bun (Conditional for Tests)
if (process.env.NODE_ENV !== 'test') {
    Bun.serve({
        port: 3000,
        fetch: app.fetch,
    });
    console.log("Server started on port 3000");
}
