import { Hono } from "hono";
import { Effect, Layer, ManagedRuntime, Runtime } from "effect";
import { serve } from "@hono/node-server";
import { handle } from "hono/aws-lambda";
import {
    DatabaseLive,
    RSSRepositoryLive,
    RSSParserLive,
    RSSServiceLive,
    RSSService
} from "@notes-app/core";

// Minimal layer - only what RSS needs
const RSSLayer = RSSServiceLive.pipe(
    Layer.provide(RSSRepositoryLive),
    Layer.provide(RSSParserLive),
    Layer.provide(DatabaseLive)
);

const runtime = ManagedRuntime.make(RSSLayer);
const app = new Hono();

// Initialize Runtime
const rt = await runtime.runtime();

// Get Latest RSS Items
app.get("/", async (c) => {
    const limit = Number(c.req.query("limit") || 50);

    const program = Effect.gen(function* (_) {
        const rssService = yield* _(RSSService);
        return yield* _(rssService.getLatestItems(limit));
    });

    const exit = await Runtime.runPromiseExit(rt)(program);

    if (exit._tag === "Failure") {
        return c.json({ error: "Failed to fetch RSS items" }, 500);
    }

    return c.json(exit.value);
});

// Trigger RSS Sync
app.post("/sync", async (c) => {
    const program = Effect.gen(function* (_) {
        const rssService = yield* _(RSSService);
        yield* _(rssService.syncFeeds());
        return { success: true };
    });

    const exit = await Runtime.runPromiseExit(rt)(program);

    if (exit._tag === "Failure") {
        return c.json({ error: "Sync failed" }, 500);
    }

    return c.json(exit.value);
});

// OpenAPI Spec endpoint
app.get("/openapi.json", (c) => {
    return c.json({
        openapi: "3.1.0",
        info: {
            title: "RSS Service API",
            version: "1.0.0",
            description: "RSS feed aggregation microservice for Notes App"
        },
        paths: {
            "/": {
                get: {
                    summary: "Get latest RSS items",
                    tags: ["RSS"],
                    parameters: [
                        {
                            name: "limit",
                            in: "query",
                            required: false,
                            schema: { type: "integer", default: 50 }
                        }
                    ],
                    responses: {
                        "200": { description: "List of RSS items" },
                        "500": { description: "Failed to fetch items" }
                    }
                }
            },
            "/sync": {
                post: {
                    summary: "Trigger RSS feed sync",
                    tags: ["RSS"],
                    responses: {
                        "200": { description: "Sync completed successfully" },
                        "500": { description: "Sync failed" }
                    }
                }
            }
        }
    });
});

// Export for AWS Lambda
export const handler = handle(app);

// Local dev server
if (process.env.NODE_ENV !== "production") {
    serve({
        fetch: app.fetch,
        port: 3003
    });
    console.log("RSS Lambda running on http://localhost:3003");
    console.log("OpenAPI spec: http://localhost:3003/openapi.json");
}
